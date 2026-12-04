import { Plus } from 'lucide-react';
import { LEDGER_GROUPS } from '../../../utils/tally';
import { inputClass } from './Modal';

// Ledger dropdown grouped like Tally's "List of Ledger Accounts", limited to `groups` when given.
export default function LedgerSelect({ ledgers, groups, value, onChange, onCreate, placeholder = 'Select ledger', excludeId }) {
  const allowed = ledgers.filter(l => (!groups || groups.includes(l.group)) && l.id !== excludeId);
  const order = LEDGER_GROUPS.map(g => g.name);
  const grouped = order
    .map(group => ({ group, items: allowed.filter(l => l.group === group) }))
    .filter(g => g.items.length);

  return (
    <div className="flex gap-2">
      <select className={inputClass} value={value || ''} onChange={e => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {grouped.map(g => (
          <optgroup key={g.group} label={g.group}>
            {g.items.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </optgroup>
        ))}
      </select>
      {onCreate && (
        <button
          type="button"
          onClick={onCreate}
          className="shrink-0 rounded-lg border border-gray-300 px-2.5 text-gray-500 hover:border-primary-400 hover:text-primary-600"
          title="Create a new ledger"
        >
          <Plus size={16} />
        </button>
      )}
    </div>
  );
}
