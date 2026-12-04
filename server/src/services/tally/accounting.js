import prisma from '../../config/db.js';

// Ledger groups, modelled on Tally's predefined groups.
// nature: which side of the Balance Sheet / P&L the group belongs to.
// direct: for P&L groups, whether it sits in the Trading account (gross profit) section.
export const LEDGER_GROUPS = {
  'Capital Account': { nature: 'Liability' },
  'Loans (Liability)': { nature: 'Liability' },
  'Current Liabilities': { nature: 'Liability' },
  'Sundry Creditors': { nature: 'Liability' },
  'Duties & Taxes': { nature: 'Liability' },
  'Fixed Assets': { nature: 'Asset' },
  'Current Assets': { nature: 'Asset' },
  'Loans & Advances (Asset)': { nature: 'Asset' },
  'Sundry Debtors': { nature: 'Asset' },
  'Bank Accounts': { nature: 'Asset' },
  'Cash-in-Hand': { nature: 'Asset' },
  'Sales Accounts': { nature: 'Income', direct: true },
  'Direct Incomes': { nature: 'Income', direct: true },
  'Indirect Incomes': { nature: 'Income', direct: false },
  'Purchase Accounts': { nature: 'Expense', direct: true },
  'Direct Expenses': { nature: 'Expense', direct: true },
  'Indirect Expenses': { nature: 'Expense', direct: false },
};

export const VOUCHER_TYPES = {
  SALES: { prefix: 'SAL' },
  PURCHASE: { prefix: 'PUR' },
  RECEIPT: { prefix: 'RCT' },
  PAYMENT: { prefix: 'PMT' },
  CONTRA: { prefix: 'CTR' },
  JOURNAL: { prefix: 'JRN' },
};

const DEFAULT_LEDGERS = [
  { systemKey: 'CASH', name: 'Cash', group: 'Cash-in-Hand' },
  { systemKey: 'SALES', name: 'Sales', group: 'Sales Accounts' },
  { systemKey: 'PURCHASE', name: 'Purchase', group: 'Purchase Accounts' },
  { systemKey: 'CGST', name: 'CGST', group: 'Duties & Taxes' },
  { systemKey: 'SGST', name: 'SGST', group: 'Duties & Taxes' },
  { systemKey: 'IGST', name: 'IGST', group: 'Duties & Taxes' },
];

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export class TallyError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const seededUsers = new Set();

// Creates the built-in ledgers (Cash, Sales, Purchase, GST) the first time a user opens Tally.
export async function ensureDefaultLedgers(userId) {
  if (seededUsers.has(userId)) return;
  const existing = await prisma.ledger.findMany({
    where: { userId, systemKey: { not: null } },
    select: { systemKey: true },
  });
  const have = new Set(existing.map(l => l.systemKey));
  const missing = DEFAULT_LEDGERS.filter(l => !have.has(l.systemKey));
  for (const ledger of missing) {
    await prisma.ledger.create({ data: { userId, ...ledger } });
  }
  seededUsers.add(userId);
}

export async function getSystemLedger(userId, systemKey) {
  await ensureDefaultLedgers(userId);
  const ledger = await prisma.ledger.findFirst({ where: { userId, systemKey } });
  if (!ledger) throw new TallyError(`System ledger ${systemKey} is missing`, 500);
  return ledger;
}

// Signed opening balance: Dr positive, Cr negative.
export const signedOpening = (ledger) =>
  (ledger.openingSide === 'Cr' ? -1 : 1) * (ledger.openingBalance || 0);

// Net movement per ledger (Dr positive) from a list of vouchers.
export function ledgerMovements(vouchers) {
  const map = new Map();
  for (const v of vouchers) {
    for (const e of v.entries) {
      const delta = e.side === 'Dr' ? e.amount : -e.amount;
      map.set(e.ledgerId, (map.get(e.ledgerId) || 0) + delta);
    }
  }
  return map;
}

// Closing balance of every ledger (Dr positive) after the given vouchers.
export function closingBalances(ledgers, vouchers) {
  const movements = ledgerMovements(vouchers);
  return ledgers.map(l => ({
    ...l,
    opening: signedOpening(l),
    closing: round2(signedOpening(l) + (movements.get(l.id) || 0)),
  }));
}

// Stock summary with weighted-average cost valuation.
export function stockSummary(stockItems, vouchers) {
  const rows = new Map(stockItems.map(s => [s.id, {
    id: s.id,
    name: s.name,
    unit: s.unit,
    openingQty: s.openingQty || 0,
    openingValue: round2((s.openingQty || 0) * (s.openingRate || 0)),
    inwardQty: 0,
    inwardValue: 0,
    outwardQty: 0,
    outwardValue: 0,
  }]));

  for (const v of vouchers) {
    if (v.type !== 'SALES' && v.type !== 'PURCHASE') continue;
    for (const item of v.items) {
      const row = item.stockItemId && rows.get(item.stockItemId);
      if (!row) continue;
      if (v.type === 'PURCHASE') {
        row.inwardQty += item.qty;
        row.inwardValue += item.amount;
      } else {
        row.outwardQty += item.qty;
        row.outwardValue += item.amount;
      }
    }
  }

  return [...rows.values()].map(r => {
    const availableQty = r.openingQty + r.inwardQty;
    const avgCost = availableQty > 0 ? (r.openingValue + r.inwardValue) / availableQty : 0;
    const closingQty = availableQty - r.outwardQty;
    return {
      ...r,
      inwardValue: round2(r.inwardValue),
      outwardValue: round2(r.outwardValue),
      closingQty: round2(closingQty),
      avgCost: round2(avgCost),
      closingValue: round2(Math.max(closingQty, 0) * avgCost),
    };
  });
}

export function parseRange(query) {
  const from = query.from ? new Date(`${query.from}T00:00:00`) : null;
  const to = query.to ? new Date(`${query.to}T23:59:59.999`) : null;
  return {
    from: from && !Number.isNaN(from.getTime()) ? from : null,
    to: to && !Number.isNaN(to.getTime()) ? to : null,
  };
}

export function dateWhere({ from, to }) {
  if (!from && !to) return {};
  return { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } };
}
