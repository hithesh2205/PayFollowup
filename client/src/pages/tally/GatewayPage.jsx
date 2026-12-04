import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Wallet, ArrowDownLeft, ArrowUpRight, Receipt, TrendingUp, BellRing } from 'lucide-react';
import api from '../../services/api';
import { VOUCHER_TYPES, apiError, formatDate, money } from '../../utils/tally';
import { ErrorBanner, Spinner } from './components/Modal';

function Tile({ label, value, hint, icon: Icon, tone }) {
  const tones = {
    pink: 'bg-primary-50 text-primary-600',
    green: 'bg-green-50 text-green-600',
    orange: 'bg-orange-50 text-orange-600',
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
  };
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm border border-gray-100">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="mt-1 text-xl font-bold text-gray-900 truncate">{value}</p>
          {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
        </div>
        <div className={`rounded-lg p-2.5 ${tones[tone]}`}><Icon size={18} /></div>
      </div>
    </div>
  );
}

export default function GatewayPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/tally/reports/summary')
      .then(res => setData(res.data))
      .catch(err => setError(apiError(err, 'Could not load the Tally summary')));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <Spinner />;

  const isEmpty = data.counts.vouchers === 0;

  return (
    <div className="space-y-6">
      {isEmpty && (
        <div className="rounded-xl border border-primary-100 bg-primary-50 p-5">
          <h3 className="font-semibold text-primary-900">Get started with your books</h3>
          <ol className="mt-2 space-y-1 text-sm text-primary-900/80 list-decimal list-inside">
            <li><Link to="/tally/ledgers" className="underline">Create ledgers</Link> for your customers, suppliers, bank and expenses (or import your PayFollowup clients).</li>
            <li><Link to="/tally/stock" className="underline">Add stock items</Link> if you sell goods (optional for services).</li>
            <li>Press <b>F8</b> to raise a GST sales invoice. Tick “Track payment” and PayFollowup will remind the customer until it is paid.</li>
          </ol>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Tile label="Cash & Bank" value={money(data.cashBankTotal)} hint={`${data.cashBank.length} account(s)`} icon={Wallet} tone="blue" />
        <Tile label="Receivables" value={money(data.receivables)} hint="Owed to you by customers" icon={ArrowDownLeft} tone="green" />
        <Tile label="Payables" value={money(data.payables)} hint="You owe suppliers" icon={ArrowUpRight} tone="orange" />
        <Tile label="Net Profit (to date)" value={money(data.netProfit)} hint="From the Profit & Loss account" icon={TrendingUp} tone="purple" />
        <Tile label="GST Payable" value={data.gstPayable >= 0 ? money(data.gstPayable) : `${money(-data.gstPayable)} credit`} hint="Output GST less input GST" icon={Receipt} tone="pink" />
        <Tile
          label="Invoices under reminders"
          value={`${data.tracking.unpaid} unpaid`}
          hint={`${money(data.tracking.outstanding)} outstanding across ${data.tracking.invoices} tracked invoice(s)`}
          icon={BellRing}
          tone="pink"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl bg-white shadow-sm border border-gray-100 lg:col-span-2">
          <div className="flex items-center justify-between p-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-900">Recent vouchers</h3>
            <Link to="/tally/vouchers" className="text-sm text-primary-600 hover:underline">Day book →</Link>
          </div>
          {data.recent.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No vouchers yet. Press F8 to create your first sales invoice.</p>
          ) : (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-gray-50">
                {data.recent.map(v => (
                  <tr key={v.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/tally/vouchers?open=${v.id}`)}>
                    <td className="p-3 text-gray-500 whitespace-nowrap">{formatDate(v.date)}</td>
                    <td className="p-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VOUCHER_TYPES[v.type].color}`}>
                        {VOUCHER_TYPES[v.type].label}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-gray-900">{v.partyName || v.entries[0]?.ledgerName}</td>
                    <td className="p-3 text-gray-500">{v.number}</td>
                    <td className="p-3 text-right font-semibold text-gray-900">{money(v.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl bg-white shadow-sm border border-gray-100 p-4">
            <h3 className="font-semibold text-gray-900 mb-3">This month</h3>
            <dl className="space-y-2 text-sm">
              {[['Sales', data.month.sales], ['Purchases', data.month.purchases], ['Receipts', data.month.receipts], ['Payments', data.month.payments]].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-gray-500">{k}</dt>
                  <dd className="font-medium text-gray-900">{money(v)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="rounded-xl bg-white shadow-sm border border-gray-100 p-4">
            <h3 className="font-semibold text-gray-900 mb-3">Top debtors</h3>
            {data.topDebtors.length === 0 ? (
              <p className="text-sm text-gray-500">Nobody owes you anything.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.topDebtors.map(d => (
                  <li key={d.id} className="flex justify-between">
                    <span className="text-gray-700 truncate">{d.name}</span>
                    <span className="font-medium text-gray-900">{money(d.balance)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
