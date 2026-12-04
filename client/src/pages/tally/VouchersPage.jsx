import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BellRing, FileText, Plus, Search } from 'lucide-react';
import api from '../../services/api';
import { VOUCHER_TYPES, apiError, formatDate, money } from '../../utils/tally';
import { ErrorBanner, Spinner, inputClass } from './components/Modal';
import VoucherForm from './components/VoucherForm';
import VoucherView from './components/VoucherView';

function PaymentBadge({ voucher }) {
  if (voucher.type !== 'SALES') return null;
  if (!voucher.payment) return <span className="text-xs text-gray-400">Not tracked</span>;
  if (voucher.payment.paid) {
    return <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Paid</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">
      <BellRing size={11} /> {money(voucher.payment.balance)} due
    </span>
  );
}

export default function VouchersPage() {
  const [params, setParams] = useSearchParams();
  const [vouchers, setVouchers] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState({ type: '', from: '', to: '', q: '' });
  const [form, setForm] = useState(null); // { type, voucher?, prefill? }
  const [viewingId, setViewingId] = useState(null);

  const load = useCallback(() => {
    const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
    api.get(`/tally/vouchers${query ? `?${query}` : ''}`)
      .then(({ data }) => { setVouchers(data.vouchers); setError(''); })
      .catch(err => setError(apiError(err, 'Could not load vouchers')));
  }, [filter]);

  useEffect(() => {
    const timer = setTimeout(load, filter.q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, filter.q]);

  // ?new=SALES (keyboard shortcuts) and ?open=<id> (links from the Gateway).
  useEffect(() => {
    const type = params.get('new');
    const open = params.get('open');
    if (type && VOUCHER_TYPES[type]) {
      setViewingId(null);
      setForm({ type });
    }
    if (open) setViewingId(open);
    if (type || open) setParams({}, { replace: true });
  }, [params, setParams]);

  const totalsByType = (vouchers || []).reduce((acc, v) => {
    acc[v.type] = (acc[v.type] || 0) + v.total;
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {Object.entries(VOUCHER_TYPES).map(([type, meta]) => (
          <button
            key={type}
            onClick={() => setForm({ type })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:border-primary-300 hover:text-primary-700"
          >
            <Plus size={14} /> {meta.label}
            <span className="rounded bg-gray-100 px-1 text-[10px] text-gray-500">{meta.key}</span>
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-white shadow-sm border border-gray-100">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className={`${inputClass} pl-9`}
              placeholder="Search number, party or narration"
              value={filter.q}
              onChange={e => setFilter(f => ({ ...f, q: e.target.value }))}
            />
          </div>
          <select className={`${inputClass} lg:w-40`} value={filter.type} onChange={e => setFilter(f => ({ ...f, type: e.target.value }))}>
            <option value="">All vouchers</option>
            {Object.entries(VOUCHER_TYPES).map(([t, m]) => <option key={t} value={t}>{m.label}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <input type="date" className={inputClass} value={filter.from} onChange={e => setFilter(f => ({ ...f, from: e.target.value }))} />
            <span className="text-gray-400 text-sm">to</span>
            <input type="date" className={inputClass} value={filter.to} onChange={e => setFilter(f => ({ ...f, to: e.target.value }))} />
          </div>
        </div>

        <ErrorBanner message={error} />
        {!vouchers ? <Spinner /> : vouchers.length === 0 ? (
          <div className="p-12 text-center">
            <FileText size={32} className="mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-900">No vouchers found</p>
            <p className="text-sm text-gray-500">Press F8 for a sales invoice, F9 for a purchase, F6 for a receipt.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-medium uppercase tracking-wider text-gray-500 border-b border-gray-100">
                  <th className="p-3">Date</th>
                  <th className="p-3">Particulars</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">No.</th>
                  <th className="p-3">Payment</th>
                  <th className="p-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {vouchers.map(v => (
                  <tr key={v.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setViewingId(v.id)}>
                    <td className="p-3 whitespace-nowrap text-gray-500">{formatDate(v.date)}</td>
                    <td className="p-3">
                      <p className="font-medium text-gray-900">{v.partyName || v.entries.map(e => e.ledgerName).join(' / ')}</p>
                      {v.narration && <p className="text-xs text-gray-500 truncate max-w-xs">{v.narration}</p>}
                    </td>
                    <td className="p-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${VOUCHER_TYPES[v.type].color}`}>{VOUCHER_TYPES[v.type].label}</span>
                    </td>
                    <td className="p-3 text-gray-600">{v.number}</td>
                    <td className="p-3"><PaymentBadge voucher={v} /></td>
                    <td className="p-3 text-right font-semibold text-gray-900 whitespace-nowrap">{money(v.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-gray-100 p-3 text-xs text-gray-500">
              {Object.entries(totalsByType).map(([t, total]) => (
                <span key={t}>{VOUCHER_TYPES[t].label}: <b className="text-gray-700">{money(total)}</b></span>
              ))}
            </div>
          </div>
        )}
      </div>

      {viewingId && (
        <VoucherView
          key={viewingId}
          voucherId={viewingId}
          onClose={() => setViewingId(null)}
          onEdit={voucher => { setViewingId(null); setForm({ type: voucher.type, voucher }); }}
          onDeleted={() => { setViewingId(null); load(); }}
          onRecordReceipt={voucher => {
            setViewingId(null);
            setForm({
              type: 'RECEIPT',
              prefill: {
                partyLedgerId: voucher.partyLedgerId,
                againstVoucherId: voucher.id,
                amount: String(voucher.payment.balance),
                narration: `Received against ${voucher.number}`,
              },
            });
          }}
        />
      )}

      {form && (
        <VoucherForm
          key={`${form.type}-${form.voucher?.id || 'new'}`}
          type={form.type}
          voucher={form.voucher}
          prefill={form.prefill}
          onClose={() => setForm(null)}
          onSaved={saved => { setForm(null); load(); setViewingId(saved.id); }}
        />
      )}
    </div>
  );
}
