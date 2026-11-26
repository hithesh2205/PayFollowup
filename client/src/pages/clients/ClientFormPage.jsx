import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';

export default function ClientFormPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  const [form, setForm] = useState({
    name: '', clientType: 'individual', organisationName: '',
    email: '', phone: '', whatsappNumber: '',
    address: '', city: '', state: '', country: '', gstin: '', notes: '',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(isEdit);

  useEffect(() => {
    if (isEdit) {
      api.get(`/clients/${id}`).then(({ data }) => {
        const c = data.client;
        setForm({
          name: c.name || '', clientType: c.clientType || 'individual',
          organisationName: c.organisationName || '',
          email: c.email || '', phone: c.phone || '', whatsappNumber: c.whatsappNumber || '',
          address: c.address || '', city: c.city || '', state: c.state || '',
          country: c.country || '', gstin: c.gstin || '', notes: c.notes || '',
        });
      }).finally(() => setPageLoading(false));
    }
  }, [id, isEdit]);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: '' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const newErrors = {};
    if (!form.name.trim()) newErrors.name = 'Client name is required';
    if (!form.email && !form.phone && !form.whatsappNumber) {
      newErrors.email = 'At least one contact method is required';
    }
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }

    setLoading(true);
    try {
      if (isEdit) {
        await api.put(`/clients/${id}`, form);
      } else {
        await api.post('/clients', form);
      }
      navigate('/clients');
    } catch (err) {
      const data = err.response?.data;
      if (data?.details) {
        const fieldErrors = {};
        data.details.forEach(d => { fieldErrors[d.field] = d.message; });
        setErrors(fieldErrors);
      }
    } finally {
      setLoading(false);
    }
  }

  if (pageLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 mb-6">
        <ArrowLeft size={16} /> Back
      </button>
      <h2 className="text-2xl font-bold text-gray-900 mb-6">{isEdit ? 'Edit Client' : 'Add New Client'}</h2>

      <form onSubmit={handleSubmit} className="space-y-6 bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Client Name *" name="name" value={form.name} onChange={handleChange} error={errors.name} />
          <Select label="Client Type" name="clientType" value={form.clientType} onChange={handleChange}
            options={[{ value: 'individual', label: 'Individual' }, { value: 'organisation', label: 'Organisation' }]} />
        </div>
        {form.clientType === 'organisation' && (
          <Input label="Organisation Name" name="organisationName" value={form.organisationName} onChange={handleChange} />
        )}

        <h3 className="text-sm font-semibold text-gray-700 border-b border-gray-200 pb-2">Contact Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Email" name="email" type="email" value={form.email} onChange={handleChange} error={errors.email} />
          <Input label="Phone" name="phone" value={form.phone} onChange={handleChange} />
          <Input label="WhatsApp Number" name="whatsappNumber" value={form.whatsappNumber} onChange={handleChange} />
          <Input label="GSTIN" name="gstin" value={form.gstin} onChange={handleChange} />
        </div>

        <h3 className="text-sm font-semibold text-gray-700 border-b border-gray-200 pb-2">Address</h3>
        <Input label="Address" name="address" value={form.address} onChange={handleChange} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input label="City" name="city" value={form.city} onChange={handleChange} />
          <Input label="State" name="state" value={form.state} onChange={handleChange} />
          <Input label="Country" name="country" value={form.country} onChange={handleChange} />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
          <textarea
            name="notes" value={form.notes} onChange={handleChange} rows={3}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
          />
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" type="button" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={loading}>{isEdit ? 'Save Changes' : 'Add Client'}</Button>
        </div>
      </form>
    </div>
  );
}
