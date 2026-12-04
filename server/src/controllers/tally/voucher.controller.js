import prisma from '../../config/db.js';
import {
  TallyError,
  VOUCHER_TYPES,
  dateWhere,
  ensureDefaultLedgers,
  getSystemLedger,
  parseRange,
  round2,
} from '../../services/tally/accounting.js';

const CASH_BANK_GROUPS = ['Cash-in-Hand', 'Bank Accounts'];

function parseDate(value, label) {
  if (!value) return null;
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) throw new TallyError(`${label} is not a valid date`);
  return date;
}

function sendError(res, error, fallback) {
  if (error instanceof TallyError) return res.status(error.status).json({ error: error.message });
  console.error(fallback, error);
  return res.status(500).json({ error: fallback });
}

// Turns the form input into a balanced double-entry voucher (items, entries and totals).
async function buildVoucher(userId, input) {
  await ensureDefaultLedgers(userId);

  const ids = [input.partyLedgerId, input.accountLedgerId, ...input.entries.map(e => e.ledgerId)].filter(Boolean);
  const ledgers = await prisma.ledger.findMany({ where: { userId, id: { in: [...new Set(ids)] } } });
  const byId = new Map(ledgers.map(l => [l.id, l]));
  const need = (id, label) => {
    if (!id) throw new TallyError(`${label} is required`);
    const ledger = byId.get(id);
    if (!ledger) throw new TallyError(`${label} not found`);
    return ledger;
  };
  const needCashBank = (id, label) => {
    const ledger = need(id, label);
    if (!CASH_BANK_GROUPS.includes(ledger.group)) {
      throw new TallyError(`${label} must be a Cash or Bank ledger`);
    }
    return ledger;
  };
  const entry = (ledger, side, amount) => ({ ledgerId: ledger.id, ledgerName: ledger.name, side, amount: round2(amount) });

  const voucher = {
    type: input.type,
    date: parseDate(input.date, 'Date'),
    taxType: input.taxType || 'INTRA',
    narration: input.narration || null,
    partyLedgerId: null,
    partyName: null,
    accountLedgerId: null,
    items: [],
    entries: [],
    subtotal: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    taxTotal: 0,
    total: 0,
    dueDate: null,
    trackPayment: false,
    againstVoucherId: null,
  };

  switch (input.type) {
    case 'SALES':
    case 'PURCHASE': {
      const isSale = input.type === 'SALES';
      const party = need(input.partyLedgerId, 'Party ledger');
      if (!input.items.length) throw new TallyError('Add at least one item');

      const stockIds = input.items.map(i => i.stockItemId).filter(Boolean);
      if (stockIds.length) {
        const found = await prisma.stockItem.count({ where: { userId, id: { in: [...new Set(stockIds)] } } });
        if (found !== new Set(stockIds).size) throw new TallyError('One of the stock items was not found');
      }

      voucher.items = input.items.map(i => {
        const amount = round2(i.qty * i.rate);
        const gstRate = i.gstRate || 0;
        return {
          stockItemId: i.stockItemId || null,
          name: i.name,
          hsn: i.hsn || null,
          unit: i.unit || null,
          qty: i.qty,
          rate: i.rate,
          gstRate,
          amount,
          taxAmount: round2(amount * gstRate / 100),
        };
      });

      voucher.subtotal = round2(voucher.items.reduce((s, i) => s + i.amount, 0));
      voucher.taxTotal = round2(voucher.items.reduce((s, i) => s + i.taxAmount, 0));
      if (voucher.taxType === 'INTER') {
        voucher.igst = voucher.taxTotal;
      } else {
        voucher.cgst = round2(voucher.taxTotal / 2);
        voucher.sgst = round2(voucher.taxTotal - voucher.cgst);
      }
      voucher.total = round2(voucher.subtotal + voucher.taxTotal);
      if (voucher.total <= 0) throw new TallyError('Invoice total must be more than zero');

      const bookLedger = input.accountLedgerId
        ? need(input.accountLedgerId, isSale ? 'Sales ledger' : 'Purchase ledger')
        : await getSystemLedger(userId, isSale ? 'SALES' : 'PURCHASE');
      const partySide = isSale ? 'Dr' : 'Cr';
      const bookSide = isSale ? 'Cr' : 'Dr';

      voucher.entries.push(entry(party, partySide, voucher.total));
      voucher.entries.push(entry(bookLedger, bookSide, voucher.subtotal));
      for (const key of ['CGST', 'SGST', 'IGST']) {
        const amount = voucher[key.toLowerCase()];
        if (amount > 0) voucher.entries.push(entry(await getSystemLedger(userId, key), bookSide, amount));
      }

      voucher.partyLedgerId = party.id;
      voucher.partyName = party.name;
      voucher.accountLedgerId = bookLedger.id;
      if (isSale) {
        voucher.dueDate = parseDate(input.dueDate, 'Due date');
        voucher.trackPayment = Boolean(input.trackPayment);
      }
      break;
    }

    case 'RECEIPT':
    case 'PAYMENT':
    case 'CONTRA': {
      if (!input.amount) throw new TallyError('Amount is required');
      const labels = {
        RECEIPT: ['Received from', 'Deposited to'],
        PAYMENT: ['Paid to', 'Paid from'],
        CONTRA: ['Deposited to', 'Withdrawn from'],
      }[input.type];

      const party = input.type === 'CONTRA'
        ? needCashBank(input.partyLedgerId, labels[0])
        : need(input.partyLedgerId, labels[0]);
      const account = needCashBank(input.accountLedgerId, labels[1]);
      if (party.id === account.id) throw new TallyError('The two ledgers must be different');

      voucher.total = round2(input.amount);
      if (input.type === 'RECEIPT') {
        // Money comes into cash/bank from the party.
        voucher.entries = [entry(account, 'Dr', voucher.total), entry(party, 'Cr', voucher.total)];
      } else {
        // PAYMENT: party/expense is debited, cash/bank credited. CONTRA: party = destination cash/bank.
        voucher.entries = [entry(party, 'Dr', voucher.total), entry(account, 'Cr', voucher.total)];
      }

      voucher.partyLedgerId = party.id;
      voucher.partyName = party.name;
      voucher.accountLedgerId = account.id;

      if (input.type === 'RECEIPT' && input.againstVoucherId) {
        const invoice = await prisma.voucher.findFirst({
          where: { id: input.againstVoucherId, userId, type: 'SALES' },
        });
        if (!invoice) throw new TallyError('The invoice this receipt is against was not found');
        if (invoice.partyLedgerId !== party.id) {
          throw new TallyError(`Invoice ${invoice.number} belongs to a different party`);
        }
        voucher.againstVoucherId = invoice.id;
      }
      break;
    }

    case 'JOURNAL': {
      if (input.entries.length < 2) throw new TallyError('A journal needs at least one debit and one credit');
      voucher.entries = input.entries.map(e => entry(need(e.ledgerId, 'Ledger'), e.side, e.amount));
      const dr = round2(voucher.entries.filter(e => e.side === 'Dr').reduce((s, e) => s + e.amount, 0));
      const cr = round2(voucher.entries.filter(e => e.side === 'Cr').reduce((s, e) => s + e.amount, 0));
      if (dr === 0 || cr === 0) throw new TallyError('A journal needs at least one debit and one credit');
      if (dr !== cr) throw new TallyError(`Debit (${dr}) and credit (${cr}) totals must match`);
      voucher.total = dr;
      break;
    }

    default:
      throw new TallyError('Unknown voucher type');
  }

  return voucher;
}

async function nextNumber(userId, type) {
  const last = await prisma.voucher.findFirst({
    where: { userId, type },
    orderBy: { seq: 'desc' },
    select: { seq: true },
  });
  const seq = (last?.seq || 0) + 1;
  return { seq, number: `${VOUCHER_TYPES[type].prefix}-${String(seq).padStart(4, '0')}` };
}

const clampPaid = (paid, amount) => round2(Math.min(Math.max(paid, 0), amount));

async function removeClient(clientId) {
  await prisma.reminder.deleteMany({ where: { clientId } });
  await prisma.client.deleteMany({ where: { id: clientId } });
}

// Keeps the PayFollowup client (the record the reminders run on) in step with a sales invoice.
async function syncInvoiceClient(userId, voucher) {
  if (voucher.type !== 'SALES') return voucher;

  const existing = voucher.clientId
    ? await prisma.client.findFirst({ where: { id: voucher.clientId, userId } })
    : null;

  if (!voucher.trackPayment) {
    if (existing) await removeClient(existing.id);
    if (voucher.clientId) {
      return prisma.voucher.update({ where: { id: voucher.id }, data: { clientId: null } });
    }
    return voucher;
  }

  const party = await prisma.ledger.findFirst({ where: { id: voucher.partyLedgerId, userId } });
  const details = {
    name: voucher.partyName,
    email: party?.email || null,
    phone: party?.phone || null,
    whatsappNumber: party?.whatsappNumber || null,
    amount: voucher.total,
    dueDate: voucher.dueDate || voucher.date,
    notes: `Tally invoice ${voucher.number}`,
  };

  if (existing) {
    const amountPaid = clampPaid(existing.amountPaid, voucher.total);
    await prisma.client.update({
      where: { id: existing.id },
      data: { ...details, amountPaid, paid: amountPaid >= voucher.total },
    });
    return voucher;
  }

  const receipts = await prisma.voucher.findMany({
    where: { userId, type: 'RECEIPT', againstVoucherId: voucher.id },
    select: { total: true },
  });
  const amountPaid = clampPaid(receipts.reduce((s, r) => s + r.total, 0), voucher.total);
  const client = await prisma.client.create({
    data: { userId, ...details, amountPaid, paid: amountPaid >= voucher.total },
  });
  return prisma.voucher.update({ where: { id: voucher.id }, data: { clientId: client.id } });
}

// Adds (sign = 1) or removes (sign = -1) a receipt's amount from the tracked invoice's client.
async function applyReceipt(userId, receipt, sign) {
  if (receipt.type !== 'RECEIPT' || !receipt.againstVoucherId) return;
  const invoice = await prisma.voucher.findFirst({ where: { id: receipt.againstVoucherId, userId } });
  if (!invoice?.clientId) return;
  const client = await prisma.client.findFirst({ where: { id: invoice.clientId, userId } });
  if (!client) return;
  const amountPaid = clampPaid(client.amountPaid + sign * receipt.total, client.amount);
  await prisma.client.update({
    where: { id: client.id },
    data: { amountPaid, paid: client.amount > 0 && amountPaid >= client.amount },
  });
}

async function withPayment(userId, vouchers) {
  const clientIds = vouchers.map(v => v.clientId).filter(Boolean);
  if (!clientIds.length) return vouchers;
  const clients = await prisma.client.findMany({ where: { userId, id: { in: clientIds } } });
  const byId = new Map(clients.map(c => [c.id, c]));
  return vouchers.map(v => {
    const client = v.clientId && byId.get(v.clientId);
    if (!client) return v;
    return {
      ...v,
      payment: {
        amount: client.amount,
        amountPaid: client.amountPaid,
        balance: round2(client.amount - client.amountPaid),
        paid: client.paid,
      },
    };
  });
}

export async function listVouchers(req, res) {
  try {
    const { type, partyLedgerId, q } = req.query;
    const where = {
      userId: req.userId,
      ...dateWhere(parseRange(req.query)),
      ...(type && VOUCHER_TYPES[type] ? { type } : {}),
      ...(partyLedgerId ? { partyLedgerId } : {}),
      ...(q ? {
        OR: [
          { number: { contains: q, mode: 'insensitive' } },
          { partyName: { contains: q, mode: 'insensitive' } },
          { narration: { contains: q, mode: 'insensitive' } },
        ],
      } : {}),
    };
    const vouchers = await prisma.voucher.findMany({
      where,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    });
    res.json({ vouchers: await withPayment(req.userId, vouchers) });
  } catch (error) {
    sendError(res, error, 'Failed to load vouchers');
  }
}

export async function getVoucher(req, res) {
  try {
    const voucher = await prisma.voucher.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!voucher) return res.status(404).json({ error: 'Voucher not found' });

    const [party, receipts, [withPay]] = await Promise.all([
      voucher.partyLedgerId ? prisma.ledger.findFirst({ where: { id: voucher.partyLedgerId, userId: req.userId } }) : null,
      voucher.type === 'SALES'
        ? prisma.voucher.findMany({
          where: { userId: req.userId, type: 'RECEIPT', againstVoucherId: voucher.id },
          orderBy: { date: 'asc' },
        })
        : [],
      withPayment(req.userId, [voucher]),
    ]);
    res.json({ voucher: withPay, party, receipts });
  } catch (error) {
    sendError(res, error, 'Failed to load voucher');
  }
}

export async function getNextNumber(req, res) {
  const { type } = req.query;
  if (!VOUCHER_TYPES[type]) return res.status(400).json({ error: 'Unknown voucher type' });
  try {
    res.json(await nextNumber(req.userId, type));
  } catch (error) {
    sendError(res, error, 'Failed to get next voucher number');
  }
}

export async function createVoucher(req, res) {
  try {
    const data = await buildVoucher(req.userId, req.validated);
    const { seq, number } = await nextNumber(req.userId, data.type);
    let voucher = await prisma.voucher.create({ data: { userId: req.userId, seq, number, ...data } });
    voucher = await syncInvoiceClient(req.userId, voucher);
    await applyReceipt(req.userId, voucher, 1);
    res.status(201).json({ voucher });
  } catch (error) {
    sendError(res, error, 'Failed to create voucher');
  }
}

export async function updateVoucher(req, res) {
  try {
    const existing = await prisma.voucher.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: 'Voucher not found' });
    if (req.validated.type !== existing.type) {
      return res.status(400).json({ error: 'The voucher type cannot be changed' });
    }

    const data = await buildVoucher(req.userId, req.validated);
    await applyReceipt(req.userId, existing, -1);
    let voucher = await prisma.voucher.update({ where: { id: existing.id }, data });
    voucher = await syncInvoiceClient(req.userId, voucher);
    await applyReceipt(req.userId, voucher, 1);
    res.json({ voucher });
  } catch (error) {
    sendError(res, error, 'Failed to update voucher');
  }
}

export async function deleteVoucher(req, res) {
  try {
    const existing = await prisma.voucher.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: 'Voucher not found' });

    if (existing.type === 'SALES') {
      const receipts = await prisma.voucher.count({
        where: { userId: req.userId, type: 'RECEIPT', againstVoucherId: existing.id },
      });
      if (receipts > 0) {
        return res.status(400).json({ error: `${receipts} receipt(s) are recorded against this invoice. Delete them first.` });
      }
      if (existing.clientId) await removeClient(existing.clientId);
    }

    await applyReceipt(req.userId, existing, -1);
    await prisma.voucher.delete({ where: { id: existing.id } });
    res.json({ message: 'Voucher deleted' });
  } catch (error) {
    sendError(res, error, 'Failed to delete voucher');
  }
}
