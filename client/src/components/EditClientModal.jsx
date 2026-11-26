import { useState } from 'react';
import { X } from 'lucide-react';
import api from '../services/api';
import Button from './ui/Button';
import Input from './ui/Input';
import {
  combineLocalDateAndTime,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../utils/clientStatus';

export default function EditClientModal({ client, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: client.name || '',
    email: client.email || '',
    phone: client.phone || '',
    whatsappNumber: client.whatsappNumber || '',
    amount: client.amount?.toString() || '',
    amountPaid: (client.amountPaid ?? 0).toString(),
    dueDate: toLocalDateInputValue(client.dueDate),
    dueTime: toLocalTimeInputValue(client.dueDate),
    notes: client.notes || '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: '' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const newErrors = {};
    const totalAmount = parseFloat(form.amount);
    const paidAmount = form.amountPaid === '' ? 0 : parseFloat(form.amountPaid);

    if (!form.name.trim()) newErrors.name = 'Client name is required';
    if (!form.amount || Number.isNaN(totalAmount) || totalAmount <= 0) {
      newErrors.amount = 'Enter a valid amount';
    }
    if (Number.isNaN(paidAmount) || paidAmount < 0) {
      newErrors.amountPaid = 'Amount paid cannot be negative';
    } else if (!Number.isNaN(totalAmount) && paidAmount > totalAmount) {
      newErrors.amountPaid = 'Cannot exceed total amount';
    }
    if (!form.dueDate) newErrors.dueDate = 'Due date is required';
    if (!form.email && !form.phone && !form.whatsappNumber) {
      newErrors.email = 'At least one contact method is required';
    }
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }

    setLoading(true);
    try {
      const { data } = await api.put(`/clients/${client.id}`, {
        name: form.name.trim(),
        email: form.email || null,
        phone: form.phone || null,
        whatsappNumber: form.whatsappNumber || null,
        amount: totalAmount,
        amountPaid: paidAmount,
        dueDate: combineLocalDateAndTime(form.dueDate, form.dueTime),
        notes: form.notes || null,
      });
      onSaved(data.client);
    } catch (err) {
      const data = err.response?.data;
      setErrors({ name: data?.error || 'Failed to update client' });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete ${client.name}? This cannot be undone.`)) return;
    try {
      await api.delete(`/clients/${client.id}`);
      onSaved(null);
    } catch { /* empty */ }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-900">Edit Client</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <Input label="Client Name *" name="name" value={form.name} onChange={handleChange} error={errors.name} />

          <div className="grid grid-cols-2 gap-3">
            <Input label="Total Amount (₹) *" name="amount" type="number" min="0" step="any" value={form.amount} onChange={handleChange} error={errors.amount} />
            <Input label="Amount Paid (₹)" name="amountPaid" type="number" min="0" step="any" value={form.amountPaid} onChange={handleChange} error={errors.amountPaid} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input label="Due Date *" name="dueDate" type="date" value={form.dueDate} onChange={handleChange} error={errors.dueDate} />
            <Input label="Due Time" name="dueTime" type="time" value={form.dueTime} onChange={handleChange} error={errors.dueTime} />
          </div>

          <Input label="Email" name="email" type="email" value={form.email} onChange={handleChange} error={errors.email} />
          <Input label="Phone" name="phone" value={form.phone} onChange={handleChange} />
          <Input label="WhatsApp Number" name="whatsappNumber" value={form.whatsappNumber} onChange={handleChange} />

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              name="notes" value={form.notes} onChange={handleChange} rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <button type="button" onClick={handleDelete} className="text-sm text-red-500 hover:text-red-700">
              Delete Client
            </button>
            <div className="flex gap-3">
              <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
              <Button type="submit" loading={loading}>Save Changes</Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
