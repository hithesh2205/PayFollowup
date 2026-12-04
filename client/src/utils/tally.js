export const LEDGER_GROUPS = [
  { name: 'Sundry Debtors', nature: 'Asset', hint: 'Customers who owe you' },
  { name: 'Sundry Creditors', nature: 'Liability', hint: 'Suppliers you owe' },
  { name: 'Bank Accounts', nature: 'Asset', hint: 'Current / savings accounts' },
  { name: 'Cash-in-Hand', nature: 'Asset', hint: 'Cash, petty cash' },
  { name: 'Sales Accounts', nature: 'Income', hint: 'Sales of goods / services' },
  { name: 'Purchase Accounts', nature: 'Expense', hint: 'Purchases of goods' },
  { name: 'Direct Incomes', nature: 'Income', hint: 'Income from core business' },
  { name: 'Indirect Incomes', nature: 'Income', hint: 'Interest, commission received' },
  { name: 'Direct Expenses', nature: 'Expense', hint: 'Freight, wages, power' },
  { name: 'Indirect Expenses', nature: 'Expense', hint: 'Rent, salary, office expenses' },
  { name: 'Duties & Taxes', nature: 'Liability', hint: 'GST, TDS' },
  { name: 'Capital Account', nature: 'Liability', hint: "Owner's capital, drawings" },
  { name: 'Loans (Liability)', nature: 'Liability', hint: 'Bank loans, unsecured loans' },
  { name: 'Current Liabilities', nature: 'Liability', hint: 'Provisions, outstanding expenses' },
  { name: 'Fixed Assets', nature: 'Asset', hint: 'Furniture, computers, vehicles' },
  { name: 'Current Assets', nature: 'Asset', hint: 'Deposits, prepaid expenses' },
  { name: 'Loans & Advances (Asset)', nature: 'Asset', hint: 'Advances given' },
];

export const CASH_BANK_GROUPS = ['Cash-in-Hand', 'Bank Accounts'];

// Keyboard shortcuts follow Tally's voucher keys.
export const VOUCHER_TYPES = {
  SALES: { label: 'Sales', key: 'F8', color: 'bg-green-100 text-green-700' },
  PURCHASE: { label: 'Purchase', key: 'F9', color: 'bg-blue-100 text-blue-700' },
  RECEIPT: { label: 'Receipt', key: 'F6', color: 'bg-emerald-100 text-emerald-700' },
  PAYMENT: { label: 'Payment', key: 'F5', color: 'bg-orange-100 text-orange-700' },
  CONTRA: { label: 'Contra', key: 'F4', color: 'bg-purple-100 text-purple-700' },
  JOURNAL: { label: 'Journal', key: 'F7', color: 'bg-gray-200 text-gray-700' },
};

export const GST_RATES = [0, 5, 12, 18, 28];

export function money(value) {
  const n = Number(value) || 0;
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Balance with Tally's Dr / Cr suffix. Dr is positive.
export function drCr(value) {
  const n = Number(value) || 0;
  if (Math.abs(n) < 0.005) return '—';
  return `${money(Math.abs(n))} ${n > 0 ? 'Dr' : 'Cr'}`;
}

export function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function toDateInput(value) {
  const d = value ? new Date(value) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function apiError(error, fallback = 'Something went wrong') {
  const data = error?.response?.data;
  if (data?.details?.length) return data.details.map(d => d.message).join(', ');
  return data?.error || fallback;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven',
  'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowHundred(n) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}

function belowThousand(n) {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rest ? belowHundred(rest) : ''].filter(Boolean).join(' ');
}

// Amount in words, Indian numbering (lakh / crore), as printed on Tally invoices.
export function amountInWords(value) {
  const rupees = Math.floor(Math.abs(value));
  const paise = Math.round((Math.abs(value) - rupees) * 100);
  const parts = [];
  let n = rupees;
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  const words = parts.length ? parts.join(' ') : 'Zero';
  return `Rupees ${words}${paise ? ` and ${belowHundred(paise)} Paise` : ''} Only`;
}
