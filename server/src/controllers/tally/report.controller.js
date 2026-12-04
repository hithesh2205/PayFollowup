import prisma from '../../config/db.js';
import {
  LEDGER_GROUPS,
  closingBalances,
  dateWhere,
  ensureDefaultLedgers,
  ledgerMovements,
  parseRange,
  round2,
  signedOpening,
  stockSummary,
} from '../../services/tally/accounting.js';

const sum = (rows, key = 'amount') => round2(rows.reduce((s, r) => s + (r[key] || 0), 0));
const nonZero = (rows) => rows.filter(r => Math.abs(r.amount) >= 0.005);

async function loadBooks(userId) {
  await ensureDefaultLedgers(userId);
  const [ledgers, vouchers, stockItems] = await Promise.all([
    prisma.ledger.findMany({ where: { userId }, orderBy: { name: 'asc' } }),
    prisma.voucher.findMany({ where: { userId }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] }),
    prisma.stockItem.findMany({ where: { userId } }),
  ]);
  return { ledgers, vouchers, stockItems };
}

const upTo = (vouchers, date) => (date ? vouchers.filter(v => v.date <= date) : vouchers);
const before = (vouchers, date) => vouchers.filter(v => v.date < date);
const within = (vouchers, { from, to }) =>
  vouchers.filter(v => (!from || v.date >= from) && (!to || v.date <= to));

function stockValue(stockItems, vouchers) {
  return round2(stockSummary(stockItems, vouchers).reduce((s, r) => s + r.closingValue, 0));
}

function openingStockValue(stockItems) {
  return round2(stockItems.reduce((s, i) => s + (i.openingQty || 0) * (i.openingRate || 0), 0));
}

// Trading + Profit & Loss account for a period.
function profitAndLoss({ ledgers, vouchers, stockItems }, range) {
  const periodVouchers = within(vouchers, range);
  const movements = ledgerMovements(periodVouchers);
  const includeOpenings = !range.from;

  const amountOf = (ledger) => {
    const net = (includeOpenings ? signedOpening(ledger) : 0) + (movements.get(ledger.id) || 0);
    return LEDGER_GROUPS[ledger.group]?.nature === 'Income' ? -net : net;
  };
  const rowsFor = (groups) => nonZero(
    ledgers
      .filter(l => groups.includes(l.group))
      .map(l => ({ id: l.id, name: l.name, group: l.group, amount: round2(amountOf(l)) })),
  );

  const openingStock = range.from
    ? stockValue(stockItems, before(vouchers, range.from))
    : openingStockValue(stockItems);
  const closingStock = stockValue(stockItems, upTo(vouchers, range.to));

  const tradingDebit = [
    ...(openingStock ? [{ name: 'Opening Stock', amount: openingStock }] : []),
    ...rowsFor(['Purchase Accounts', 'Direct Expenses']),
  ];
  const tradingCredit = [
    ...rowsFor(['Sales Accounts', 'Direct Incomes']),
    ...(closingStock ? [{ name: 'Closing Stock', amount: closingStock }] : []),
  ];
  const grossProfit = round2(sum(tradingCredit) - sum(tradingDebit));
  const indirectExpenses = rowsFor(['Indirect Expenses']);
  const indirectIncomes = rowsFor(['Indirect Incomes']);
  const netProfit = round2(grossProfit + sum(indirectIncomes) - sum(indirectExpenses));

  return { tradingDebit, tradingCredit, grossProfit, indirectExpenses, indirectIncomes, netProfit, openingStock, closingStock };
}

function balanceSheet(books, to) {
  const vouchers = upTo(books.vouchers, to);
  const balances = closingBalances(books.ledgers, vouchers);
  const pl = profitAndLoss({ ...books, vouchers }, { from: null, to });

  const section = (nature) => {
    const groups = Object.entries(LEDGER_GROUPS).filter(([, g]) => g.nature === nature).map(([name]) => name);
    return groups.map(group => {
      const ledgers = nonZero(
        balances
          .filter(l => l.group === group)
          .map(l => ({ id: l.id, name: l.name, amount: round2(nature === 'Asset' ? l.closing : -l.closing) })),
      );
      return { group, ledgers, total: sum(ledgers) };
    });
  };

  const liabilities = section('Liability');
  const assets = section('Asset');

  if (pl.closingStock) {
    const current = assets.find(g => g.group === 'Current Assets');
    current.ledgers.unshift({ name: 'Closing Stock', amount: pl.closingStock });
    current.total = sum(current.ledgers);
  }
  liabilities.push({
    group: 'Profit & Loss A/c',
    ledgers: [{ name: pl.netProfit >= 0 ? 'Net Profit' : 'Net Loss', amount: pl.netProfit }],
    total: pl.netProfit,
  });

  const liabilityTotal = round2(liabilities.reduce((s, g) => s + g.total, 0));
  const assetTotal = round2(assets.reduce((s, g) => s + g.total, 0));
  const difference = round2(assetTotal - liabilityTotal);

  return {
    liabilities: liabilities.filter(g => g.ledgers.length),
    assets: assets.filter(g => g.ledgers.length),
    // Unbalanced opening balances show up here, as in Tally.
    difference,
    total: Math.max(assetTotal, liabilityTotal),
    netProfit: pl.netProfit,
  };
}

export async function getSummary(req, res) {
  try {
    const books = await loadBooks(req.userId);
    const balances = closingBalances(books.ledgers, books.vouchers);
    const byGroup = (groups) => balances.filter(l => groups.includes(l.group));

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonth = books.vouchers.filter(v => v.date >= monthStart);
    const monthTotal = (type, key = 'total') =>
      round2(thisMonth.filter(v => v.type === type).reduce((s, v) => s + v[key], 0));

    const tracked = books.vouchers.filter(v => v.type === 'SALES' && v.clientId);
    const trackedClients = tracked.length
      ? await prisma.client.findMany({ where: { userId: req.userId, id: { in: tracked.map(v => v.clientId) } } })
      : [];

    const debtors = byGroup(['Sundry Debtors']).filter(l => l.closing > 0.005);
    const pl = profitAndLoss(books, { from: null, to: null });

    res.json({
      cashBank: byGroup(['Cash-in-Hand', 'Bank Accounts']).map(l => ({ id: l.id, name: l.name, balance: l.closing })),
      cashBankTotal: round2(byGroup(['Cash-in-Hand', 'Bank Accounts']).reduce((s, l) => s + l.closing, 0)),
      receivables: round2(debtors.reduce((s, l) => s + l.closing, 0)),
      payables: round2(byGroup(['Sundry Creditors']).reduce((s, l) => s + Math.max(-l.closing, 0), 0)),
      gstPayable: round2(-byGroup(['Duties & Taxes']).reduce((s, l) => s + l.closing, 0)),
      netProfit: pl.netProfit,
      month: {
        sales: monthTotal('SALES'),
        purchases: monthTotal('PURCHASE'),
        receipts: monthTotal('RECEIPT'),
        payments: monthTotal('PAYMENT'),
      },
      topDebtors: debtors
        .sort((a, b) => b.closing - a.closing)
        .slice(0, 5)
        .map(l => ({ id: l.id, name: l.name, balance: l.closing })),
      tracking: {
        invoices: trackedClients.length,
        unpaid: trackedClients.filter(c => !c.paid).length,
        outstanding: round2(trackedClients.reduce((s, c) => s + Math.max(c.amount - c.amountPaid, 0), 0)),
      },
      recent: [...books.vouchers].reverse().slice(0, 8),
      counts: {
        ledgers: books.ledgers.length,
        stockItems: books.stockItems.length,
        vouchers: books.vouchers.length,
      },
    });
  } catch (error) {
    console.error('Tally summary error:', error);
    res.status(500).json({ error: 'Failed to load summary' });
  }
}

export async function getTrialBalance(req, res) {
  try {
    const { to } = parseRange(req.query);
    const books = await loadBooks(req.userId);
    const balances = closingBalances(books.ledgers, upTo(books.vouchers, to));

    const rows = balances
      .filter(l => Math.abs(l.closing) >= 0.005)
      .map(l => ({
        id: l.id,
        name: l.name,
        group: l.group,
        debit: l.closing > 0 ? l.closing : 0,
        credit: l.closing < 0 ? -l.closing : 0,
      }))
      .sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));

    const debit = sum(rows, 'debit');
    const credit = sum(rows, 'credit');
    res.json({ rows, debit, credit, difference: round2(debit - credit) });
  } catch (error) {
    console.error('Trial balance error:', error);
    res.status(500).json({ error: 'Failed to load trial balance' });
  }
}

export async function getProfitLoss(req, res) {
  try {
    const books = await loadBooks(req.userId);
    res.json(profitAndLoss(books, parseRange(req.query)));
  } catch (error) {
    console.error('Profit & loss error:', error);
    res.status(500).json({ error: 'Failed to load profit & loss' });
  }
}

export async function getBalanceSheet(req, res) {
  try {
    const books = await loadBooks(req.userId);
    res.json(balanceSheet(books, parseRange(req.query).to));
  } catch (error) {
    console.error('Balance sheet error:', error);
    res.status(500).json({ error: 'Failed to load balance sheet' });
  }
}

export async function getStockSummary(req, res) {
  try {
    const { to } = parseRange(req.query);
    const books = await loadBooks(req.userId);
    const rows = stockSummary(books.stockItems, upTo(books.vouchers, to));
    res.json({ rows, totalValue: sum(rows, 'closingValue') });
  } catch (error) {
    console.error('Stock summary error:', error);
    res.status(500).json({ error: 'Failed to load stock summary' });
  }
}

export async function getGstSummary(req, res) {
  try {
    const vouchers = await prisma.voucher.findMany({
      where: { userId: req.userId, type: { in: ['SALES', 'PURCHASE'] }, ...dateWhere(parseRange(req.query)) },
    });

    const totals = (type) => {
      const list = vouchers.filter(v => v.type === type);
      return {
        count: list.length,
        taxable: sum(list, 'subtotal'),
        cgst: sum(list, 'cgst'),
        sgst: sum(list, 'sgst'),
        igst: sum(list, 'igst'),
        tax: sum(list, 'taxTotal'),
        total: sum(list, 'total'),
      };
    };

    const rateWise = (type) => {
      const map = new Map();
      for (const v of vouchers.filter(x => x.type === type)) {
        for (const i of v.items) {
          const row = map.get(i.gstRate) || { rate: i.gstRate, taxable: 0, tax: 0 };
          row.taxable += i.amount;
          row.tax += i.taxAmount;
          map.set(i.gstRate, row);
        }
      }
      return [...map.values()]
        .map(r => ({ ...r, taxable: round2(r.taxable), tax: round2(r.tax) }))
        .sort((a, b) => a.rate - b.rate);
    };

    const outward = totals('SALES');
    const inward = totals('PURCHASE');
    res.json({
      outward,
      inward,
      outwardRates: rateWise('SALES'),
      inwardRates: rateWise('PURCHASE'),
      net: {
        cgst: round2(outward.cgst - inward.cgst),
        sgst: round2(outward.sgst - inward.sgst),
        igst: round2(outward.igst - inward.igst),
        total: round2(outward.tax - inward.tax),
      },
    });
  } catch (error) {
    console.error('GST summary error:', error);
    res.status(500).json({ error: 'Failed to load GST summary' });
  }
}
