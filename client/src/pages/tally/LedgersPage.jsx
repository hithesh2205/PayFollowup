import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Edit2, Lock, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import { LEDGER_GROUPS, VOUCHER_TYPES, apiError, drCr, formatDate, money } from '../../utils/tally';
import Modal, { ErrorBanner, Spinner, inputClass } from './components/Modal';
import LedgerForm from './components/LedgerForm';

function LedgerStatement({ ledger, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/tally/ledgers/${ledger.id}/statement`)
      .then(res => setData(res.data))
      .catch(err => setError(apiError(err, 'Could not load the statement')));
  }, [ledger.id]);

  return (
    <Modal title={`Ledger: ${ledger.name}`} subtitle={ledger.group} onClose={onClose} size="xl">
      <div className="p-5">
        <ErrorBanner message={error} />
        {!data && !error ? <Spinner /> : data && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b border-gray-200">
                  <th className="p-2">Date</th>
                  <th className="p-2">Particulars</th>
                  <th className="p-2">Vch type</th>
                  <th className="p-2">Vch no.</th>
                  <th className="p-2 text-right">Debit</th>
                  <th className="p-2 text-right">Credit</th>
                  <th className="p-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                <tr className="bg-gray-50">
                  <td className="p-2" colSpan={6}><b>Opening balance</b></td>
                  <td className="p-2 text-right font-medium">{drCr(data.opening)}</td>
                </tr>
                {data.rows.map(r => (
                  <tr key={r.voucherId}>
                    <td className="p-2 whitespace-nowrap text-gray-500">{formatDate(r.date)}</td>
                    <td className="p-2">{r.particulars}</td>
                    <td className="p-2 text-gray-600">{VOUCHER_TYPES[r.type].label}</td>
                    <td className="p-2 text-gray-600">{r.number}</td>
                    <td className="p-2 text-right">{r.debit ? money(r.debit) : ''}</td>
                    <td className="p-2 text-right">{r.credit ? money(r.credit) : ''}</td>
                    <td className="p-2 text-right whitespace-nowrap">{drCr(r.balance)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-200 font-semibold">
                  <td className="p-2" colSpan={6}>Closing balance</td>
                  <td className="p-2 text-right">{drCr(data.closing)}</td>
                </tr>
              </tbody>
            </table>
            {data.rows.length === 0 && <p className="mt-3 text-sm text-gray-500">No vouchers posted to this ledger yet.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function LedgersPage() {
  const [ledgers, setLedgers] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [editing, setEditing] = useState(null); // ledger or {} for new
  const [statementOf, setStatementOf] = useState(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(() => {
    api.get('/tally/ledgers')
      .then(({ data }) => setLedgers(data.ledgers))
      .catch(err => setError(apiError(err, 'Could not load ledgers')));
  }, []);

  useEffect(load, [load]);

  const grouped = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = (ledgers || []).filter(l =>
      (!group || l.group === group) && (!term || l.name.toLowerCase().includes(term)));
    return LEDGER_GROUPS
      .map(g => ({ ...g, ledgers: list.filter(l => l.group === g.name) }))
      .filter(g => g.ledgers.length);
  }, [ledgers, search, group]);

  async function handleDelete(ledger) {
    if (!window.confirm(`Delete ledger "${ledger.name}"?`)) return;
    try {
      await api.delete(`/tally/ledgers/${ledger.id}`);
      setError('');
      load();
    } catch (err) {
      setError(apiError(err, 'Could not delete the ledger'));
    }
  }

  async function importClients() {
    setImporting(true);
    try {
      const { data } = await api.post('/tally/ledgers/import-clients');
      setNotice(data.created
        ? `Created ${data.created} customer ledger(s) from your PayFollowup clients.`
        : 'All your clients already have ledgers.');
      load();
    } catch (err) {
      setError(apiError(err, 'Could not import clients'));
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Search ledgers" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className={`${inputClass} sm:w-56`} value={group} onChange={e => setGroup(e.target.value)}>
          <option value="">All groups</option>
          {LEDGER_GROUPS.map(g => <option key={g.name} value={g.name}>{g.name}</option>)}
        </select>
        <Button variant="outline" onClick={importClients} loading={importing}><UserPlus size={15} /> Import clients</Button>
        <Button onClick={() => setEditing({})}><Plus size={15} /> Create ledger</Button>
      </div>

      <ErrorBanner message={error} />
      {notice && <div className="rounded-lg bg-green-50 border border-green-100 px-4 py-3 text-sm text-green-800">{notice}</div>}

      {!ledgers ? <Spinner /> : (
        <div className="space-y-4">
          {grouped.map(g => (
            <div key={g.name} className="rounded-xl bg-white shadow-sm border border-gray-100">
              <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
                <h3 className="text-sm font-semibold text-gray-900">{g.name}</h3>
                <span className="text-xs text-gray-500">{g.nature}</span>
              </div>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-50">
                  {g.ledgers.map(l => (
                    <tr key={l.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5">
                        <button className="font-medium text-gray-900 hover:text-primary-600 text-left" onClick={() => setStatementOf(l)}>
                          {l.name}
                        </button>
                        {l.systemKey && <Lock size={11} className="inline ml-1.5 text-gray-400" />}
                        {(l.phone || l.whatsappNumber || l.email) && (
                          <p className="text-xs text-gray-500">{[l.phone || l.whatsappNumber, l.email].filter(Boolean).join(' · ')}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-gray-900 whitespace-nowrap">{drCr(l.closing)}</td>
                      <td className="px-4 py-2.5 w-32">
                        <div className="flex justify-end gap-1">
                          <button className="p-1.5 rounded text-gray-500 hover:bg-gray-100" title="Statement" onClick={() => setStatementOf(l)}><BookOpen size={15} /></button>
                          <button className="p-1.5 rounded text-gray-500 hover:bg-gray-100" title="Alter" onClick={() => setEditing(l)}><Edit2 size={15} /></button>
                          {!l.systemKey && (
                            <button className="p-1.5 rounded text-gray-500 hover:bg-red-50 hover:text-red-500" title="Delete" onClick={() => handleDelete(l)}><Trash2 size={15} /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {grouped.length === 0 && <p className="text-sm text-gray-500">No ledgers match your search.</p>}
        </div>
      )}

      {editing && (
        <LedgerForm
          ledger={editing.id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      {statementOf && <LedgerStatement ledger={statementOf} onClose={() => setStatementOf(null)} />}
    </div>
  );
}
