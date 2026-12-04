import { useEffect, useMemo, useState } from 'react';
import { BellRing, Plus, Trash2 } from 'lucide-react';
import api from '../../../services/api';
import Button from '../../../components/ui/Button';
import {
  CASH_BANK_GROUPS, GST_RATES, VOUCHER_TYPES, apiError, money, toDateInput,
} from '../../../utils/tally';
import Modal, { ErrorBanner, Field, Spinner, inputClass } from './Modal';
import LedgerForm from './LedgerForm';
import LedgerSelect from './LedgerSelect';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const emptyItem = () => ({ stockItemId: '', name: '', hsn: '', unit: 'Nos', qty: '1', rate: '', gstRate: '18' });
const emptyEntry = (side) => ({ ledgerId: '', side, amount: '' });
const addDays = (dateStr, days) => {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toDateInput(d);
};

const PARTY_LABELS = {
  RECEIPT: ['Received from', 'Deposited to (cash / bank)'],
  PAYMENT: ['Paid to', 'Paid from (cash / bank)'],
  CONTRA: ['Deposited to (cash / bank)', 'Withdrawn from (cash / bank)'],
};

function initialState(type, voucher, prefill) {
  const date = toDateInput(voucher?.date);
  const state = {
    date,
    partyLedgerId: voucher?.partyLedgerId || '',
    accountLedgerId: voucher?.accountLedgerId || '',
    taxType: voucher?.taxType || 'INTRA',
    items: voucher?.items?.length
      ? voucher.items.map(i => ({
        stockItemId: i.stockItemId || '',
        name: i.name,
        hsn: i.hsn || '',
        unit: i.unit || '',
        qty: String(i.qty),
        rate: String(i.rate),
        gstRate: String(i.gstRate),
      }))
      : [emptyItem()],
    entries: type === 'JOURNAL' && voucher?.entries?.length
      ? voucher.entries.map(e => ({ ledgerId: e.ledgerId, side: e.side, amount: String(e.amount) }))
      : [emptyEntry('Dr'), emptyEntry('Cr')],
    amount: voucher && type !== 'SALES' && type !== 'PURCHASE' && type !== 'JOURNAL' ? String(voucher.total) : '',
    narration: voucher?.narration || '',
    dueDate: voucher?.dueDate ? toDateInput(voucher.dueDate) : addDays(date, 15),
    trackPayment: voucher ? Boolean(voucher.trackPayment) : type === 'SALES',
    againstVoucherId: voucher?.againstVoucherId || '',
  };
  return { ...state, ...prefill };
}

export default function VoucherForm({ type, voucher, prefill, onClose, onSaved }) {
  const meta = VOUCHER_TYPES[type];
  const isInvoice = type === 'SALES' || type === 'PURCHASE';
  const [form, setForm] = useState(() => initialState(type, voucher, prefill));
  const [ledgers, setLedgers] = useState(null);
  const [stockItems, setStockItems] = useState([]);
  const [number, setNumber] = useState(voucher?.number || '');
  const [openInvoices, setOpenInvoices] = useState([]);
  const [creatingLedger, setCreatingLedger] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/tally/ledgers'),
      isInvoice ? api.get('/tally/stock-items') : Promise.resolve({ data: { items: [] } }),
      voucher ? Promise.resolve(null) : api.get(`/tally/vouchers/next-number?type=${type}`),
    ])
      .then(([l, s, n]) => {
        setLedgers(l.data.ledgers);
        setStockItems(s.data.items);
        const cash = l.data.ledgers.find(x => x.systemKey === 'CASH');
        if (cash && (type === 'RECEIPT' || type === 'PAYMENT')) {
          setForm(f => (f.accountLedgerId ? f : { ...f, accountLedgerId: cash.id }));
        }
        if (n) setNumber(n.data.number);
      })
      .catch(err => setError(apiError(err, 'Could not load ledgers')));
  }, [type, voucher, isInvoice]);

  // Receipts can be set against a tracked sales invoice, which updates its reminder balance.
  useEffect(() => {
    if (type !== 'RECEIPT' || !form.partyLedgerId) { setOpenInvoices([]); return; }
    api.get(`/tally/vouchers?type=SALES&partyLedgerId=${form.partyLedgerId}`)
      .then(({ data }) => setOpenInvoices(
        data.vouchers.filter(v => v.payment && (!v.payment.paid || v.id === form.againstVoucherId)),
      ))
      .catch(() => setOpenInvoices([]));
  }, [type, form.partyLedgerId, form.againstVoucherId]);

  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const ledgerById = useMemo(() => new Map((ledgers || []).map(l => [l.id, l])), [ledgers]);
  const party = ledgerById.get(form.partyLedgerId);

  const totals = useMemo(() => {
    const lines = form.items.map(i => {
      const amount = round2((Number(i.qty) || 0) * (Number(i.rate) || 0));
      return { amount, tax: round2(amount * (Number(i.gstRate) || 0) / 100) };
    });
    const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0));
    const tax = round2(lines.reduce((s, l) => s + l.tax, 0));
    const cgst = round2(tax / 2);
    return { lines, subtotal, tax, cgst, sgst: round2(tax - cgst), total: round2(subtotal + tax) };
  }, [form.items]);

  const journalTotals = useMemo(() => ({
    dr: round2(form.entries.filter(e => e.side === 'Dr').reduce((s, e) => s + (Number(e.amount) || 0), 0)),
    cr: round2(form.entries.filter(e => e.side === 'Cr').reduce((s, e) => s + (Number(e.amount) || 0), 0)),
  }), [form.entries]);

  function updateItem(index, patch) {
    setForm(f => ({ ...f, items: f.items.map((it, i) => (i === index ? { ...it, ...patch } : it)) }));
  }

  function pickStockItem(index, stockItemId) {
    const s = stockItems.find(x => x.id === stockItemId);
    if (!s) { updateItem(index, { stockItemId: '' }); return; }
    updateItem(index, {
      stockItemId,
      name: s.name,
      hsn: s.hsn || '',
      unit: s.unit,
      rate: String(type === 'SALES' ? s.salesRate : s.purchaseRate),
      gstRate: String(s.gstRate),
    });
  }

  function updateEntry(index, patch) {
    setForm(f => ({ ...f, entries: f.entries.map((e, i) => (i === index ? { ...e, ...patch } : e)) }));
  }

  function pickParty(id, known) {
    const ledger = known || ledgerById.get(id);
    setForm(f => ({
      ...f,
      partyLedgerId: id,
      againstVoucherId: '',
      // Only customers (debtors) are chased for payment by default.
      trackPayment: type === 'SALES' && !voucher ? ledger?.group === 'Sundry Debtors' : f.trackPayment,
    }));
  }

  function handleLedgerCreated(ledger) {
    setLedgers(list => [...list, { ...ledger, closing: 0 }]);
    const { target } = creatingLedger;
    setCreatingLedger(null);
    if (target === 'party') pickParty(ledger.id, ledger);
    else if (target === 'account') set('accountLedgerId', ledger.id);
    else if (typeof target === 'number') updateEntry(target, { ledgerId: ledger.id });
  }

  function buildPayload() {
    const base = {
      type,
      date: form.date,
      narration: form.narration,
    };
    if (isInvoice) {
      return {
        ...base,
        partyLedgerId: form.partyLedgerId,
        taxType: form.taxType,
        items: form.items
          .filter(i => i.name.trim() || i.stockItemId)
          .map(i => ({
            stockItemId: i.stockItemId || null,
            name: i.name.trim(),
            hsn: i.hsn,
            unit: i.unit,
            qty: Number(i.qty),
            rate: Number(i.rate) || 0,
            gstRate: Number(i.gstRate) || 0,
          })),
        ...(type === 'SALES' ? { dueDate: form.dueDate, trackPayment: form.trackPayment } : {}),
      };
    }
    if (type === 'JOURNAL') {
      return {
        ...base,
        entries: form.entries
          .filter(e => e.ledgerId && Number(e.amount) > 0)
          .map(e => ({ ledgerId: e.ledgerId, side: e.side, amount: Number(e.amount) })),
      };
    }
    return {
      ...base,
      partyLedgerId: form.partyLedgerId,
      accountLedgerId: form.accountLedgerId,
      amount: Number(form.amount),
      againstVoucherId: type === 'RECEIPT' ? form.againstVoucherId || null : null,
    };
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (isInvoice && totals.total <= 0) { setError('Add at least one item with a quantity and rate'); return; }
    if (type === 'JOURNAL' && journalTotals.dr !== journalTotals.cr) {
      setError('Debit and credit totals must match'); return;
    }
    if (!isInvoice && type !== 'JOURNAL' && !(Number(form.amount) > 0)) { setError('Enter an amount'); return; }

    setSaving(true);
    try {
      const payload = buildPayload();
      const { data } = voucher
        ? await api.put(`/tally/vouchers/${voucher.id}`, payload)
        : await api.post('/tally/vouchers', payload);
      onSaved(data.voucher);
    } catch (err) {
      setError(apiError(err, 'Could not save the voucher'));
    } finally {
      setSaving(false);
    }
  }

  const noContact = type === 'SALES' && form.trackPayment && party && !party.email && !party.phone && !party.whatsappNumber;
  const accountGroups = CASH_BANK_GROUPS;
  const invoiceLedgerGroups = LEDGER_GROUPS_FOR_PARTY[type];

  return (
    <Modal
      title={`${voucher ? 'Alter' : 'New'} ${meta.label} Voucher`}
      subtitle={`${number || '…'} · shortcut ${meta.key}`}
      onClose={onClose}
      size={isInvoice || type === 'JOURNAL' ? '2xl' : 'lg'}
    >
      {!ledgers ? <Spinner /> : (
        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          <ErrorBanner message={error} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Voucher no.">
              <input className={inputClass} value={number} disabled />
            </Field>
            <Field label="Date">
              <input type="date" className={inputClass} value={form.date} onChange={e => set('date', e.target.value)} required />
            </Field>
            {isInvoice && (
              <Field label="GST type">
                <select className={inputClass} value={form.taxType} onChange={e => set('taxType', e.target.value)}>
                  <option value="INTRA">Within state (CGST + SGST)</option>
                  <option value="INTER">Other state (IGST)</option>
                </select>
              </Field>
            )}
          </div>

          {/* Party / accounts */}
          {isInvoice && (
            <Field label={type === 'SALES' ? 'Party (customer)' : 'Party (supplier)'}>
              <LedgerSelect
                ledgers={ledgers}
                groups={invoiceLedgerGroups}
                value={form.partyLedgerId}
                onChange={id => pickParty(id)}
                onCreate={() => setCreatingLedger({ target: 'party', group: type === 'SALES' ? 'Sundry Debtors' : 'Sundry Creditors' })}
                placeholder="Select party ledger"
              />
              {party?.gstin && <p className="text-xs text-gray-500 mt-1">GSTIN {party.gstin}{party.state ? ` · ${party.state}` : ''}</p>}
            </Field>
          )}

          {PARTY_LABELS[type] && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={PARTY_LABELS[type][0]}>
                <LedgerSelect
                  ledgers={ledgers}
                  groups={type === 'CONTRA' ? accountGroups : undefined}
                  value={form.partyLedgerId}
                  onChange={id => pickParty(id)}
                  excludeId={form.accountLedgerId}
                  onCreate={() => setCreatingLedger({
                    target: 'party',
                    group: type === 'RECEIPT' ? 'Sundry Debtors' : type === 'PAYMENT' ? 'Indirect Expenses' : 'Bank Accounts',
                  })}
                />
              </Field>
              <Field label={PARTY_LABELS[type][1]}>
                <LedgerSelect
                  ledgers={ledgers}
                  groups={accountGroups}
                  value={form.accountLedgerId}
                  onChange={id => set('accountLedgerId', id)}
                  excludeId={form.partyLedgerId}
                  onCreate={() => setCreatingLedger({ target: 'account', group: 'Bank Accounts' })}
                />
              </Field>
              {type === 'RECEIPT' && openInvoices.length > 0 && (
                <Field label="Against invoice (updates its reminder balance)">
                  <select
                    className={inputClass}
                    value={form.againstVoucherId}
                    onChange={e => {
                      const inv = openInvoices.find(v => v.id === e.target.value);
                      setForm(f => ({
                        ...f,
                        againstVoucherId: e.target.value,
                        amount: inv && !f.amount ? String(inv.payment.balance) : f.amount,
                      }));
                    }}
                  >
                    <option value="">On account (no specific invoice)</option>
                    {openInvoices.map(v => (
                      <option key={v.id} value={v.id}>
                        {v.number} · balance {money(v.payment.balance)}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Amount">
                <input
                  type="number" min="0.01" step="0.01" className={inputClass}
                  value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0.00"
                />
              </Field>
            </div>
          )}

          {/* Items */}
          {isInvoice && (
            <div className="rounded-lg border border-gray-200 overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="p-2 text-left w-[30%]">Item</th>
                    <th className="p-2 text-left">HSN/SAC</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-left">Unit</th>
                    <th className="p-2 text-right">Rate</th>
                    <th className="p-2 text-right">GST %</th>
                    <th className="p-2 text-right">Amount</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {form.items.map((item, i) => (
                    <tr key={i} className="align-top">
                      <td className="p-2 space-y-1">
                        {stockItems.length > 0 && (
                          <select className={inputClass} value={item.stockItemId} onChange={e => pickStockItem(i, e.target.value)}>
                            <option value="">— Service / other item —</option>
                            {stockItems.map(s => <option key={s.id} value={s.id}>{s.name} ({s.closingQty} {s.unit} in stock)</option>)}
                          </select>
                        )}
                        {!item.stockItemId && (
                          <input className={inputClass} value={item.name} onChange={e => updateItem(i, { name: e.target.value })} placeholder="Description" />
                        )}
                      </td>
                      <td className="p-2"><input className={inputClass} value={item.hsn} onChange={e => updateItem(i, { hsn: e.target.value })} /></td>
                      <td className="p-2"><input type="number" min="0" step="any" className={`${inputClass} text-right w-20`} value={item.qty} onChange={e => updateItem(i, { qty: e.target.value })} /></td>
                      <td className="p-2"><input className={`${inputClass} w-16`} value={item.unit} onChange={e => updateItem(i, { unit: e.target.value })} /></td>
                      <td className="p-2"><input type="number" min="0" step="0.01" className={`${inputClass} text-right w-28`} value={item.rate} onChange={e => updateItem(i, { rate: e.target.value })} /></td>
                      <td className="p-2">
                        <select className={`${inputClass} w-20`} value={item.gstRate} onChange={e => updateItem(i, { gstRate: e.target.value })}>
                          {[...new Set([...GST_RATES, Number(item.gstRate)])].map(r => <option key={r} value={r}>{r}%</option>)}
                        </select>
                      </td>
                      <td className="p-2 text-right font-medium text-gray-900 whitespace-nowrap pt-4">{money(totals.lines[i].amount)}</td>
                      <td className="p-2 pt-3">
                        <button
                          type="button"
                          className="p-1.5 rounded text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-30"
                          disabled={form.items.length === 1}
                          onClick={() => setForm(f => ({ ...f, items: f.items.filter((_, x) => x !== i) }))}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-col gap-3 border-t border-gray-100 p-3 sm:flex-row sm:items-start sm:justify-between">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-700"
                  onClick={() => setForm(f => ({ ...f, items: [...f.items, emptyItem()] }))}
                >
                  <Plus size={15} /> Add item
                </button>
                <dl className="text-sm space-y-1 min-w-[240px]">
                  <div className="flex justify-between"><dt className="text-gray-500">Taxable value</dt><dd>{money(totals.subtotal)}</dd></div>
                  {form.taxType === 'INTRA' ? (
                    <>
                      <div className="flex justify-between"><dt className="text-gray-500">CGST</dt><dd>{money(totals.cgst)}</dd></div>
                      <div className="flex justify-between"><dt className="text-gray-500">SGST</dt><dd>{money(totals.sgst)}</dd></div>
                    </>
                  ) : (
                    <div className="flex justify-between"><dt className="text-gray-500">IGST</dt><dd>{money(totals.tax)}</dd></div>
                  )}
                  <div className="flex justify-between border-t border-gray-200 pt-1 text-base font-bold text-gray-900">
                    <dt>Total</dt><dd>{money(totals.total)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* Journal entries */}
          {type === 'JOURNAL' && (
            <div className="rounded-lg border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="p-2 text-left w-24">Dr / Cr</th>
                    <th className="p-2 text-left">Particulars (ledger)</th>
                    <th className="p-2 text-right w-40">Amount</th>
                    <th className="p-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {form.entries.map((en, i) => (
                    <tr key={i}>
                      <td className="p-2">
                        <select className={inputClass} value={en.side} onChange={e => updateEntry(i, { side: e.target.value })}>
                          <option value="Dr">Dr</option>
                          <option value="Cr">Cr</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <LedgerSelect
                          ledgers={ledgers}
                          value={en.ledgerId}
                          onChange={id => updateEntry(i, { ledgerId: id })}
                          onCreate={() => setCreatingLedger({ target: i, group: 'Indirect Expenses' })}
                        />
                      </td>
                      <td className="p-2">
                        <input type="number" min="0" step="0.01" className={`${inputClass} text-right`} value={en.amount} onChange={e => updateEntry(i, { amount: e.target.value })} />
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          className="p-1.5 rounded text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-30"
                          disabled={form.entries.length <= 2}
                          onClick={() => setForm(f => ({ ...f, entries: f.entries.filter((_, x) => x !== i) }))}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex items-center justify-between border-t border-gray-100 p-3 text-sm">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-medium text-primary-600 hover:text-primary-700"
                  onClick={() => setForm(f => ({
                    ...f,
                    entries: [...f.entries, emptyEntry(journalTotals.dr > journalTotals.cr ? 'Cr' : 'Dr')],
                  }))}
                >
                  <Plus size={15} /> Add line
                </button>
                <div className={`font-medium ${journalTotals.dr === journalTotals.cr ? 'text-gray-700' : 'text-red-600'}`}>
                  Dr {money(journalTotals.dr)} · Cr {money(journalTotals.cr)}
                  {journalTotals.dr !== journalTotals.cr && ` · difference ${money(Math.abs(journalTotals.dr - journalTotals.cr))}`}
                </div>
              </div>
            </div>
          )}

          {/* PayFollowup link */}
          {type === 'SALES' && (
            <div className={`rounded-lg border p-4 ${form.trackPayment ? 'border-primary-200 bg-primary-50' : 'border-gray-200'}`}>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-primary-500"
                  checked={form.trackPayment}
                  onChange={e => set('trackPayment', e.target.checked)}
                />
                <span>
                  <span className="flex items-center gap-1.5 font-medium text-gray-900"><BellRing size={15} /> Track payment &amp; send reminders</span>
                  <span className="block text-xs text-gray-600 mt-0.5">
                    Adds this invoice to your Dashboard. Receipts entered against it update the balance automatically.
                  </span>
                </span>
              </label>
              {form.trackPayment && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Payment due on">
                    <input type="date" className={inputClass} value={form.dueDate} onChange={e => set('dueDate', e.target.value)} />
                  </Field>
                  <div className="flex items-end gap-2 text-xs">
                    {[7, 15, 30, 45].map(d => (
                      <button key={d} type="button" className="rounded-md border border-gray-300 bg-white px-2 py-1.5 hover:border-primary-400" onClick={() => set('dueDate', addDays(form.date, d))}>
                        {d} days
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {noContact && (
                <p className="mt-3 text-xs text-orange-700">
                  {party.name} has no phone, WhatsApp or email. Alter the ledger to add one so reminders can reach them.
                </p>
              )}
            </div>
          )}

          <Field label="Narration">
            <textarea className={inputClass} rows={2} value={form.narration} onChange={e => set('narration', e.target.value)} placeholder="Optional note" />
          </Field>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={saving}>{voucher ? 'Save changes' : `Save ${meta.label.toLowerCase()}`}</Button>
          </div>
        </form>
      )}

      {creatingLedger && (
        <LedgerForm
          defaultGroup={creatingLedger.group}
          onClose={() => setCreatingLedger(null)}
          onSaved={handleLedgerCreated}
        />
      )}
    </Modal>
  );
}

// Which ledgers may be the party on an invoice.
const LEDGER_GROUPS_FOR_PARTY = {
  SALES: ['Sundry Debtors', 'Cash-in-Hand', 'Bank Accounts', 'Current Assets', 'Loans & Advances (Asset)', 'Sundry Creditors'],
  PURCHASE: ['Sundry Creditors', 'Cash-in-Hand', 'Bank Accounts', 'Current Liabilities', 'Sundry Debtors'],
};
