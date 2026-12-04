import { useCallback, useEffect, useState } from 'react';
import { Edit2, Package, Plus, Trash2 } from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import { GST_RATES, apiError, money } from '../../utils/tally';
import Modal, { ErrorBanner, Field, Spinner, inputClass } from './components/Modal';

const NUMBER_FIELDS = ['gstRate', 'salesRate', 'purchaseRate', 'openingQty', 'openingRate'];

function StockItemForm({ item, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: item?.name || '',
    unit: item?.unit || 'Nos',
    hsn: item?.hsn || '',
    gstRate: String(item?.gstRate ?? 18),
    salesRate: item ? String(item.salesRate) : '',
    purchaseRate: item ? String(item.purchaseRate) : '',
    openingQty: item ? String(item.openingQty) : '',
    openingRate: item ? String(item.openingRate) : '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { setError('Item name is required'); return; }
    const payload = { ...form, name: form.name.trim() };
    for (const key of NUMBER_FIELDS) {
      payload[key] = form[key] === '' ? 0 : Number(form[key]);
      if (Number.isNaN(payload[key]) || payload[key] < 0) { setError('Rates and quantities must be positive numbers'); return; }
    }
    setSaving(true);
    try {
      const { data } = item
        ? await api.put(`/tally/stock-items/${item.id}`, payload)
        : await api.post('/tally/stock-items', payload);
      onSaved(data.item);
    } catch (err) {
      setError(apiError(err, 'Could not save the item'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={item ? 'Alter Stock Item' : 'Create Stock Item'} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <ErrorBanner message={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Name" className="sm:col-span-2">
            <input className={inputClass} value={form.name} onChange={set('name')} autoFocus />
          </Field>
          <Field label="Unit">
            <input className={inputClass} value={form.unit} onChange={set('unit')} placeholder="Nos, Kg, Box" />
          </Field>
          <Field label="HSN / SAC">
            <input className={inputClass} value={form.hsn} onChange={set('hsn')} />
          </Field>
          <Field label="GST rate">
            <select className={inputClass} value={form.gstRate} onChange={set('gstRate')}>
              {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
            </select>
          </Field>
          <div />
          <Field label="Selling rate">
            <input type="number" min="0" step="0.01" className={inputClass} value={form.salesRate} onChange={set('salesRate')} />
          </Field>
          <Field label="Purchase rate">
            <input type="number" min="0" step="0.01" className={inputClass} value={form.purchaseRate} onChange={set('purchaseRate')} />
          </Field>
          <div />
          <Field label="Opening quantity">
            <input type="number" min="0" step="any" className={inputClass} value={form.openingQty} onChange={set('openingQty')} />
          </Field>
          <Field label="Opening rate (cost)">
            <input type="number" min="0" step="0.01" className={inputClass} value={form.openingRate} onChange={set('openingRate')} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{item ? 'Save changes' : 'Create item'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function StockPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    api.get('/tally/stock-items')
      .then(({ data }) => setItems(data.items))
      .catch(err => setError(apiError(err, 'Could not load stock items')));
  }, []);

  useEffect(load, [load]);

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    try {
      await api.delete(`/tally/stock-items/${item.id}`);
      setError('');
      load();
    } catch (err) {
      setError(apiError(err, 'Could not delete the item'));
    }
  }

  const totalValue = (items || []).reduce((s, i) => s + i.closingValue, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {items ? `${items.length} item(s) · closing stock value ${money(totalValue)}` : ''}
        </p>
        <Button onClick={() => setEditing({})}><Plus size={15} /> Create item</Button>
      </div>
      <ErrorBanner message={error} />

      {!items ? <Spinner /> : items.length === 0 ? (
        <div className="rounded-xl bg-white shadow-sm border border-gray-100 p-12 text-center">
          <Package size={32} className="mx-auto mb-3 text-gray-300" />
          <p className="font-medium text-gray-900">No stock items</p>
          <p className="text-sm text-gray-500">Add the goods you buy and sell to track quantities and stock value. Service businesses can skip this.</p>
        </div>
      ) : (
        <div className="rounded-xl bg-white shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium uppercase tracking-wider text-gray-500 border-b border-gray-100">
                <th className="p-3">Item</th>
                <th className="p-3">HSN</th>
                <th className="p-3 text-right">GST</th>
                <th className="p-3 text-right">Selling rate</th>
                <th className="p-3 text-right">In stock</th>
                <th className="p-3 text-right">Value</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {items.map(i => (
                <tr key={i.id} className="hover:bg-gray-50">
                  <td className="p-3 font-medium text-gray-900">{i.name}</td>
                  <td className="p-3 text-gray-600">{i.hsn}</td>
                  <td className="p-3 text-right text-gray-600">{i.gstRate}%</td>
                  <td className="p-3 text-right">{money(i.salesRate)}</td>
                  <td className={`p-3 text-right font-medium ${i.closingQty < 0 ? 'text-red-600' : 'text-gray-900'}`}>
                    {i.closingQty} {i.unit}
                  </td>
                  <td className="p-3 text-right">{money(i.closingValue)}</td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <button className="p-1.5 rounded text-gray-500 hover:bg-gray-100" title="Alter" onClick={() => setEditing(i)}><Edit2 size={15} /></button>
                      <button className="p-1.5 rounded text-gray-500 hover:bg-red-50 hover:text-red-500" title="Delete" onClick={() => handleDelete(i)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <StockItemForm
          item={editing.id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}
