import prisma from '../../config/db.js';
import {
  closingBalances,
  ensureDefaultLedgers,
  round2,
  signedOpening,
} from '../../services/tally/accounting.js';

async function nameTaken(userId, name, exceptId) {
  const clash = await prisma.ledger.findFirst({
    where: {
      userId,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  return Boolean(clash);
}

function cleanLedger(data) {
  return {
    name: data.name,
    group: data.group,
    openingBalance: data.openingBalance ?? 0,
    openingSide: data.openingSide ?? 'Dr',
    email: data.email || null,
    phone: data.phone || null,
    whatsappNumber: data.whatsappNumber || null,
    gstin: data.gstin ? data.gstin.toUpperCase() : null,
    address: data.address || null,
    state: data.state || null,
  };
}

export async function listLedgers(req, res) {
  try {
    await ensureDefaultLedgers(req.userId);
    const [ledgers, vouchers] = await Promise.all([
      prisma.ledger.findMany({ where: { userId: req.userId }, orderBy: { name: 'asc' } }),
      prisma.voucher.findMany({ where: { userId: req.userId }, select: { entries: true } }),
    ]);
    res.json({ ledgers: closingBalances(ledgers, vouchers) });
  } catch (error) {
    console.error('List ledgers error:', error);
    res.status(500).json({ error: 'Failed to load ledgers' });
  }
}

export async function createLedger(req, res) {
  try {
    const data = cleanLedger(req.validated);
    if (await nameTaken(req.userId, data.name)) {
      return res.status(400).json({ error: 'A ledger with this name already exists' });
    }
    const ledger = await prisma.ledger.create({ data: { userId: req.userId, ...data } });
    res.status(201).json({ ledger });
  } catch (error) {
    console.error('Create ledger error:', error);
    res.status(500).json({ error: 'Failed to create ledger' });
  }
}

export async function updateLedger(req, res) {
  try {
    const existing = await prisma.ledger.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: 'Ledger not found' });

    const data = cleanLedger(req.validated);
    if (existing.systemKey && data.group !== existing.group) {
      return res.status(400).json({ error: 'The group of a built-in ledger cannot be changed' });
    }
    if (await nameTaken(req.userId, data.name, existing.id)) {
      return res.status(400).json({ error: 'A ledger with this name already exists' });
    }

    const ledger = await prisma.ledger.update({ where: { id: existing.id }, data });
    if (ledger.name !== existing.name) {
      await prisma.voucher.updateMany({
        where: { userId: req.userId, partyLedgerId: ledger.id },
        data: { partyName: ledger.name },
      });
    }
    res.json({ ledger });
  } catch (error) {
    console.error('Update ledger error:', error);
    res.status(500).json({ error: 'Failed to update ledger' });
  }
}

export async function deleteLedger(req, res) {
  try {
    const existing = await prisma.ledger.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: 'Ledger not found' });
    if (existing.systemKey) {
      return res.status(400).json({ error: 'Built-in ledgers cannot be deleted' });
    }

    const used = await prisma.voucher.count({
      where: {
        userId: req.userId,
        OR: [
          { partyLedgerId: existing.id },
          { accountLedgerId: existing.id },
          { entries: { some: { ledgerId: existing.id } } },
        ],
      },
    });
    if (used > 0) {
      return res.status(400).json({ error: `This ledger is used in ${used} voucher(s). Delete those first.` });
    }

    await prisma.ledger.delete({ where: { id: existing.id } });
    res.json({ message: 'Ledger deleted' });
  } catch (error) {
    console.error('Delete ledger error:', error);
    res.status(500).json({ error: 'Failed to delete ledger' });
  }
}

// Account statement: every voucher that touches this ledger, with a running balance.
export async function ledgerStatement(req, res) {
  try {
    const ledger = await prisma.ledger.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!ledger) return res.status(404).json({ error: 'Ledger not found' });

    const vouchers = await prisma.voucher.findMany({
      where: { userId: req.userId, entries: { some: { ledgerId: ledger.id } } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });

    let balance = signedOpening(ledger);
    const rows = [];
    for (const v of vouchers) {
      let debit = 0;
      let credit = 0;
      for (const e of v.entries) {
        if (e.ledgerId !== ledger.id) continue;
        if (e.side === 'Dr') debit += e.amount; else credit += e.amount;
      }
      balance = round2(balance + debit - credit);
      const counterpart = v.entries.find(e => e.ledgerId !== ledger.id);
      rows.push({
        voucherId: v.id,
        date: v.date,
        type: v.type,
        number: v.number,
        particulars: counterpart?.ledgerName || '',
        narration: v.narration,
        debit: round2(debit),
        credit: round2(credit),
        balance,
      });
    }

    res.json({ ledger, opening: signedOpening(ledger), closing: balance, rows });
  } catch (error) {
    console.error('Ledger statement error:', error);
    res.status(500).json({ error: 'Failed to load ledger statement' });
  }
}

// Creates a Sundry Debtors ledger for each PayFollowup client that doesn't have one yet.
export async function importClientsAsLedgers(req, res) {
  try {
    await ensureDefaultLedgers(req.userId);
    const [clients, ledgers] = await Promise.all([
      prisma.client.findMany({ where: { userId: req.userId } }),
      prisma.ledger.findMany({ where: { userId: req.userId }, select: { name: true } }),
    ]);
    const taken = new Set(ledgers.map(l => l.name.toLowerCase()));

    let created = 0;
    for (const client of clients) {
      const key = client.name.trim().toLowerCase();
      if (!key || taken.has(key)) continue;
      await prisma.ledger.create({
        data: {
          userId: req.userId,
          name: client.name.trim(),
          group: 'Sundry Debtors',
          email: client.email,
          phone: client.phone,
          whatsappNumber: client.whatsappNumber,
        },
      });
      taken.add(key);
      created += 1;
    }
    res.json({ created });
  } catch (error) {
    console.error('Import clients error:', error);
    res.status(500).json({ error: 'Failed to import clients' });
  }
}
