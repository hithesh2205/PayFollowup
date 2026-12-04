import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../context/AuthContext';
import { Printer } from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import { apiError, money } from '../../utils/tally';
import { ErrorBanner, Spinner, inputClass } from './components/Modal';

const REPORTS = [
  { key: 'profit-loss', label: 'Profit & Loss', range: true },
  { key: 'balance-sheet', label: 'Balance Sheet', range: false },
  { key: 'trial-balance', label: 'Trial Balance', range: false },
  { key: 'stock-summary', label: 'Stock Summary', range: false },
  { key: 'gst', label: 'GST Summary', range: true },
];

const amt = (n) => (Math.abs(n) < 0.005 ? '' : money(n));

// One side of a Tally-style T account.
function Side({ title, rows, total }) {
  return (
    <div className="flex flex-col">
      <div className="flex justify-between border-b-2 border-gray-200 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
        <span>{title}</span><span>Amount</span>
      </div>
      <div className="flex-1 divide-y divide-gray-50">
        {rows.map((r, i) => (
          <div key={i} className={`flex justify-between px-3 py-1.5 ${r.bold ? 'font-semibold text-gray-900' : r.indent ? 'pl-7 text-gray-600' : 'text-gray-800'}`}>
            <span>{r.name}</span><span>{amt(r.amount)}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-between border-t-2 border-gray-300 px-3 py-2 font-bold text-gray-900">
        <span>Total</span><span>{money(total)}</span>
      </div>
    </div>
  );
}

function TwoSided({ left, right }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x divide-gray-200 text-sm">
      <Side {...left} />
      <Side {...right} />
    </div>
  );
}

function ProfitLoss({ data }) {
  const gp = data.grossProfit;
  const tradingLeft = [...data.tradingDebit, ...(gp > 0 ? [{ name: 'Gross Profit c/o', amount: gp, bold: true }] : [])];
  const tradingRight = [...data.tradingCredit, ...(gp < 0 ? [{ name: 'Gross Loss c/o', amount: -gp, bold: true }] : [])];
  const tradingTotal = Math.max(
    tradingLeft.reduce((s, r) => s + r.amount, 0),
    tradingRight.reduce((s, r) => s + r.amount, 0),
  );

  const np = data.netProfit;
  const plLeft = [
    ...(gp < 0 ? [{ name: 'Gross Loss b/f', amount: -gp }] : []),
    ...data.indirectExpenses,
    ...(np > 0 ? [{ name: 'Net Profit', amount: np, bold: true }] : []),
  ];
  const plRight = [
    ...(gp > 0 ? [{ name: 'Gross Profit b/f', amount: gp }] : []),
    ...data.indirectIncomes,
    ...(np < 0 ? [{ name: 'Net Loss', amount: -np, bold: true }] : []),
  ];
  const plTotal = Math.max(plLeft.reduce((s, r) => s + r.amount, 0), plRight.reduce((s, r) => s + r.amount, 0));

  return (
    <div className="space-y-6">
      <div className={`rounded-lg p-4 text-center ${np >= 0 ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
        <p className="text-sm">{np >= 0 ? 'Net Profit' : 'Net Loss'}</p>
        <p className="text-2xl font-bold">{money(Math.abs(np))}</p>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-gray-700">Trading Account</p>
        <TwoSided left={{ title: 'Particulars (Dr)', rows: tradingLeft, total: tradingTotal }} right={{ title: 'Particulars (Cr)', rows: tradingRight, total: tradingTotal }} />
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-gray-700">Profit &amp; Loss Account</p>
        <TwoSided left={{ title: 'Particulars (Dr)', rows: plLeft, total: plTotal }} right={{ title: 'Particulars (Cr)', rows: plRight, total: plTotal }} />
      </div>
    </div>
  );
}

function BalanceSheet({ data }) {
  const flatten = (groups) => groups.flatMap(g => [
    { name: g.group, amount: g.total, bold: true },
    ...(g.ledgers.length > 1 || g.ledgers[0]?.name !== g.group
      ? g.ledgers.map(l => ({ name: l.name, amount: l.amount, indent: true }))
      : []),
  ]);
  const liabilities = flatten(data.liabilities);
  const assets = flatten(data.assets);
  if (data.difference > 0) liabilities.push({ name: 'Difference in opening balances', amount: data.difference, bold: true });
  if (data.difference < 0) assets.push({ name: 'Difference in opening balances', amount: -data.difference, bold: true });

  return (
    <div className="space-y-3">
      <TwoSided left={{ title: 'Liabilities', rows: liabilities, total: data.total }} right={{ title: 'Assets', rows: assets, total: data.total }} />
      {data.difference !== 0 && (
        <p className="text-xs text-orange-700">
          Opening balances entered in ledgers do not match. Check the opening balances of your ledgers (or add your capital account) to clear the difference.
        </p>
      )}
    </div>
  );
}

function TrialBalance({ data }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b-2 border-gray-200">
          <th className="p-2">Particulars</th>
          <th className="p-2">Group</th>
          <th className="p-2 text-right">Debit</th>
          <th className="p-2 text-right">Credit</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-50">
        {data.rows.map(r => (
          <tr key={r.id}>
            <td className="p-2 text-gray-900">{r.name}</td>
            <td className="p-2 text-gray-500">{r.group}</td>
            <td className="p-2 text-right">{amt(r.debit)}</td>
            <td className="p-2 text-right">{amt(r.credit)}</td>
          </tr>
        ))}
        {data.difference !== 0 && (
          <tr className="text-orange-700">
            <td className="p-2" colSpan={2}>Difference in opening balances</td>
            <td className="p-2 text-right">{data.difference < 0 ? money(-data.difference) : ''}</td>
            <td className="p-2 text-right">{data.difference > 0 ? money(data.difference) : ''}</td>
          </tr>
        )}
        <tr className="border-t-2 border-gray-300 font-bold">
          <td className="p-2" colSpan={2}>Grand Total</td>
          <td className="p-2 text-right">{money(Math.max(data.debit, data.credit))}</td>
          <td className="p-2 text-right">{money(Math.max(data.debit, data.credit))}</td>
        </tr>
      </tbody>
    </table>
  );
}

function StockSummary({ data }) {
  if (!data.rows.length) return <p className="text-sm text-gray-500">No stock items yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b-2 border-gray-200">
          <th className="p-2">Item</th>
          <th className="p-2 text-right">Opening</th>
          <th className="p-2 text-right">Inward</th>
          <th className="p-2 text-right">Outward</th>
          <th className="p-2 text-right">Closing qty</th>
          <th className="p-2 text-right">Avg cost</th>
          <th className="p-2 text-right">Value</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-50">
        {data.rows.map(r => (
          <tr key={r.id}>
            <td className="p-2 text-gray-900">{r.name}</td>
            <td className="p-2 text-right">{r.openingQty} {r.unit}</td>
            <td className="p-2 text-right">{r.inwardQty} {r.unit}</td>
            <td className="p-2 text-right">{r.outwardQty} {r.unit}</td>
            <td className={`p-2 text-right font-medium ${r.closingQty < 0 ? 'text-red-600' : ''}`}>{r.closingQty} {r.unit}</td>
            <td className="p-2 text-right">{money(r.avgCost)}</td>
            <td className="p-2 text-right">{money(r.closingValue)}</td>
          </tr>
        ))}
        <tr className="border-t-2 border-gray-300 font-bold">
          <td className="p-2" colSpan={6}>Total closing stock</td>
          <td className="p-2 text-right">{money(data.totalValue)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function GstSummary({ data }) {
  const heads = [['Taxable value', 'taxable'], ['CGST', 'cgst'], ['SGST', 'sgst'], ['IGST', 'igst'], ['Total tax', 'tax'], ['Invoice value', 'total']];
  return (
    <div className="space-y-6">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b-2 border-gray-200">
            <th className="p-2">Particulars</th>
            <th className="p-2 text-right">Outward (sales) · {data.outward.count}</th>
            <th className="p-2 text-right">Inward (purchases) · {data.inward.count}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {heads.map(([label, key]) => (
            <tr key={key} className={key === 'tax' ? 'font-semibold' : ''}>
              <td className="p-2">{label}</td>
              <td className="p-2 text-right">{money(data.outward[key])}</td>
              <td className="p-2 text-right">{money(data.inward[key])}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['CGST', data.net.cgst], ['SGST', data.net.sgst], ['IGST', data.net.igst], ['Net GST payable', data.net.total]].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
            <p className="text-xs text-gray-500">{k}</p>
            <p className={`text-lg font-bold ${v < 0 ? 'text-green-700' : 'text-gray-900'}`}>
              {v < 0 ? `${money(-v)} ITC` : money(v)}
            </p>
          </div>
        ))}
      </div>

      {data.outwardRates.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-700">Rate-wise outward supplies</p>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-50">
              {data.outwardRates.map(r => (
                <tr key={r.rate}>
                  <td className="p-2">GST {r.rate}%</td>
                  <td className="p-2 text-right">Taxable {money(r.taxable)}</td>
                  <td className="p-2 text-right">Tax {money(r.tax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const VIEWS = {
  'profit-loss': ProfitLoss,
  'balance-sheet': BalanceSheet,
  'trial-balance': TrialBalance,
  'stock-summary': StockSummary,
  gst: GstSummary,
};

export default function ReportsPage() {
  const [report, setReport] = useState('profit-loss');
  const [range, setRange] = useState({ from: '', to: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const meta = REPORTS.find(r => r.key === report);
  const { user } = useAuth();

  useEffect(() => {
    setData(null);
    setError('');
    const query = new URLSearchParams();
    if (meta.range && range.from) query.set('from', range.from);
    if (range.to) query.set('to', range.to);
    api.get(`/tally/reports/${report}?${query}`)
      .then(res => setData(res.data))
      .catch(err => setError(apiError(err, 'Could not load the report')));
  }, [report, range, meta.range]);

  const View = VIEWS[report];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1">
          {REPORTS.map(r => (
            <button
              key={r.key}
              onClick={() => setReport(r.key)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${report === r.key ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {meta.range && (
            <>
              <input type="date" className={inputClass} value={range.from} onChange={e => setRange(r => ({ ...r, from: e.target.value }))} />
              <span className="text-sm text-gray-400">to</span>
            </>
          )}
          {!meta.range && <span className="text-sm text-gray-500 whitespace-nowrap">As on</span>}
          <input type="date" className={inputClass} value={range.to} onChange={e => setRange(r => ({ ...r, to: e.target.value }))} />
          <Button variant="outline" onClick={() => window.print()} title="Print"><Printer size={15} /></Button>
        </div>
      </div>

      <div className="rounded-xl bg-white shadow-sm border border-gray-100 p-5 overflow-x-auto">
        <h3 className="mb-4 text-lg font-semibold text-gray-900">{meta.label}</h3>
        <ErrorBanner message={error} />
        {!data && !error ? <Spinner /> : data && <View data={data} />}
      </div>

      {data && createPortal(
        <div className="print-only">
          <div className="text-center mb-4">
            <h1 className="text-xl font-bold">{user?.businessName || user?.fullName}</h1>
            <p className="text-sm">
              {meta.label}
              {meta.range && range.from ? ` · ${range.from} to ${range.to || 'date'}` : range.to ? ` · as on ${range.to}` : ''}
            </p>
          </div>
          <View data={data} />
        </div>,
        document.body,
      )}
    </div>
  );
}
