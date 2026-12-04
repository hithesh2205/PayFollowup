import { useState } from 'react';
import api from '../../../services/api';
import Button from '../../../components/ui/Button';
import { LEDGER_GROUPS, apiError } from '../../../utils/tally';
import Modal, { ErrorBanner, Field, inputClass } from './Modal';

const PARTY_GROUPS = ['Sundry Debtors', 'Sundry Creditors'];

export default function LedgerForm({ ledger, defaultGroup = 'Sundry Debtors', onClose, onSaved }) {
  const [form, setForm] = useState({
    name: ledger?.name || '',
    group: ledger?.group || defaultGroup,
    openingBalance: ledger?.openingBalance ? String(ledger.openingBalance) : '',
    openingSide: ledger?.openingSide || 'Dr',
    email: ledger?.email || '',
    phone: ledger?.phone || '',
    whatsappNumber: ledger?.whatsappNumber || '',
    gstin: ledger?.gstin || '',
    state: ledger?.state || '',
    address: ledger?.address || '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const isParty = PARTY_GROUPS.includes(form.group);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { setError('Ledger name is required'); return; }
    const opening = form.openingBalance === '' ? 0 : Number(form.openingBalance);
    if (Number.isNaN(opening) || opening < 0) { setError('Opening balance must be a positive number'); return; }

    setSaving(true);
    setError('');
    try {
      const payload = { ...form, name: form.name.trim(), openingBalance: opening };
      const { data } = ledger
        ? await api.put(`/tally/ledgers/${ledger.id}`, payload)
        : await api.post('/tally/ledgers', payload);
      onSaved(data.ledger);
    } catch (err) {
      setError(apiError(err, 'Could not save the ledger'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={ledger ? 'Alter Ledger' : 'Create Ledger'}
      subtitle="Ledgers are the accounts every voucher posts to"
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <ErrorBanner message={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name">
            <input className={inputClass} value={form.name} onChange={set('name')} autoFocus placeholder="e.g. Sharma Traders" />
          </Field>
          <Field label="Under (group)">
            <select className={inputClass} value={form.group} onChange={set('group')} disabled={Boolean(ledger?.systemKey)}>
              {LEDGER_GROUPS.map(g => <option key={g.name} value={g.name}>{g.name} — {g.hint}</option>)}
            </select>
          </Field>
          <Field label="Opening balance">
            <div className="flex gap-2">
              <input className={inputClass} type="number" min="0" step="0.01" value={form.openingBalance} onChange={set('openingBalance')} placeholder="0.00" />
              <select className={`${inputClass} w-24`} value={form.openingSide} onChange={set('openingSide')}>
                <option value="Dr">Dr</option>
                <option value="Cr">Cr</option>
              </select>
            </div>
          </Field>
          <Field label="GSTIN">
            <input className={`${inputClass} uppercase`} value={form.gstin} onChange={set('gstin')} maxLength={15} placeholder="Optional" />
          </Field>
        </div>

        {isParty && (
          <div className="rounded-lg border border-gray-100 bg-gray-50 p-4 space-y-4">
            <p className="text-xs text-gray-500">
              Contact details are used for payment reminders on invoices you track.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Phone">
                <input className={inputClass} value={form.phone} onChange={set('phone')} placeholder="+91…" />
              </Field>
              <Field label="WhatsApp">
                <input className={inputClass} value={form.whatsappNumber} onChange={set('whatsappNumber')} placeholder="+91…" />
              </Field>
              <Field label="Email">
                <input className={inputClass} type="email" value={form.email} onChange={set('email')} placeholder="name@company.com" />
              </Field>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="State">
            <input className={inputClass} value={form.state} onChange={set('state')} placeholder="e.g. Karnataka" />
          </Field>
          <Field label="Address" className="sm:col-span-2">
            <input className={inputClass} value={form.address} onChange={set('address')} placeholder="Optional" />
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{ledger ? 'Save changes' : 'Create ledger'}</Button>
        </div>
      </form>
    </Modal>
  );
}
