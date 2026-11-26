import { useState, useEffect } from 'react';
import { CheckCircle, Edit2, RotateCcw } from 'lucide-react';
import api from '../../services/api';
import EditClientModal from '../../components/EditClientModal';
import { formatDueDateTime, getClientAmounts } from '../../utils/clientStatus';

export default function PaidPage() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingClient, setEditingClient] = useState(null);

  useEffect(() => { loadClients(); }, []);

  async function loadClients() {
    try {
      const { data } = await api.get('/clients?status=paid');
      setClients(data.clients || []);
    } catch { /* empty */ } finally {
      setLoading(false);
    }
  }

  async function markAsPending(clientId) {
    try {
      await api.put(`/clients/${clientId}`, { paid: false });
      setClients(prev => prev.filter(c => c.id !== clientId));
    } catch { /* empty */ }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Paid Clients</h2>
        <p className="text-sm text-gray-500">Clients who have completed their full payment</p>
      </div>

      {clients.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="rounded-full bg-green-50 p-6 w-20 h-20 mx-auto mb-4 flex items-center justify-center">
            <CheckCircle size={32} className="text-green-400" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No paid clients yet</h3>
          <p className="text-sm text-gray-500">When clients pay their full amount, they&apos;ll appear here.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-100">
                  <th className="p-4">Client</th>
                  <th className="p-4">Amount Paid</th>
                  <th className="p-4">Due Time</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {clients.map(client => {
                  const { total, paid } = getClientAmounts(client);
                  return (
                    <tr key={client.id} className="hover:bg-gray-50 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-green-100 flex items-center justify-center text-green-700 font-semibold text-sm">
                            {client.name?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{client.name}</p>
                            {client.email && <p className="text-xs text-gray-500">{client.email}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="font-semibold text-gray-900">₹{paid.toLocaleString('en-IN')}</p>
                        <p className="text-xs text-gray-500">of ₹{total.toLocaleString('en-IN')} total</p>
                      </td>
                      <td className="p-4 text-sm text-gray-600">
                        {formatDueDateTime(client.dueDate)}
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-green-100 text-green-700">
                          Paid
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => markAsPending(client.id)}
                            className="p-2 rounded-lg text-orange-500 hover:bg-orange-50 transition-colors"
                            title="Mark as Pending"
                          >
                            <RotateCcw size={16} />
                          </button>
                          <button
                            onClick={() => setEditingClient(client)}
                            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
                            title="Edit"
                          >
                            <Edit2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editingClient && (
        <EditClientModal
          client={editingClient}
          onClose={() => setEditingClient(null)}
          onSaved={() => { setEditingClient(null); loadClients(); }}
        />
      )}
    </div>
  );
}
