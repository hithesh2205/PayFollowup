import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Search, MoreHorizontal, Mail, Phone } from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/ui/Button';

export default function ClientsPage() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => { loadClients(); }, []);

  async function loadClients() {
    try {
      const { data } = await api.get('/clients');
      setClients(data.clients);
    } catch { /* empty */ } finally {
      setLoading(false);
    }
  }

  const filtered = clients.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.email?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Clients</h2>
        <Link to="/clients/new">
          <Button size="sm"><UserPlus size={14} /> Add Client</Button>
        </Link>
      </div>

      {clients.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="rounded-full bg-primary-50 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
            <UserPlus size={28} className="text-primary-400" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No clients yet</h3>
          <p className="text-sm text-gray-500 mb-4">Add your first client to start tracking invoices</p>
          <Link to="/clients/new"><Button>Add Your First Client</Button></Link>
        </div>
      ) : (
        <>
          <div className="relative mb-4 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text" placeholder="Search clients..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-100">
                    <th className="p-4">Name</th>
                    <th className="p-4">Type</th>
                    <th className="p-4">Contact</th>
                    <th className="p-4">Invoices</th>
                    <th className="p-4">Outstanding</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(client => (
                    <tr key={client.id} className="hover:bg-gray-50 transition-colors">
                      <td className="p-4">
                        <Link to={`/clients/${client.id}`} className="font-medium text-gray-900 hover:text-primary-600">
                          {client.name}
                        </Link>
                        {client.organisationName && (
                          <p className="text-xs text-gray-500">{client.organisationName}</p>
                        )}
                      </td>
                      <td className="p-4 text-sm text-gray-600 capitalize">{client.clientType}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          {client.email && <span className="flex items-center gap-1"><Mail size={12} />{client.email}</span>}
                          {client.phone && <span className="flex items-center gap-1"><Phone size={12} />{client.phone}</span>}
                        </div>
                      </td>
                      <td className="p-4 text-sm text-gray-600">{client._count?.invoices || 0}</td>
                      <td className="p-4 text-sm font-medium text-gray-900">₹{(client.outstanding || 0).toLocaleString()}</td>
                      <td className="p-4">
                        <Link to={`/clients/${client.id}`} className="text-sm text-primary-600 hover:text-primary-700">View</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
