import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Plus, Edit2, Check, Send, AlertTriangle,
  Clock, IndianRupee, Users, FileText, Mail, MessageCircle, X,
} from 'lucide-react';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import AddClientModal from '../../components/AddClientModal';
import EditClientModal from '../../components/EditClientModal';
import ReminderModal from '../../components/ReminderModal';
import {
  buildChannelUrl,
  buildReminderMessage,
  formatDueDateTime,
  getClientAmounts,
  getDueTimeInfo,
  getWhatsAppContact,
} from '../../utils/clientStatus';

function StatCard({ title, value, subtitle, icon: Icon, color }) {
  const colorClasses = {
    pink: 'bg-primary-50 text-primary-600',
    green: 'bg-green-50 text-green-600',
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-blue-50 text-blue-600',
  };

  return (
    <div className="rounded-xl bg-white p-5 shadow-sm border border-gray-100">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-gray-500">{subtitle}</p>}
        </div>
        <div className={`rounded-lg p-3 ${colorClasses[color]}`}>
          <Icon size={20} />
        </div>
      </div>
    </div>
  );
}

function DeadlineExceededPopup({ client, totalOverdueCount, onDismiss, onSendQuick, onOpenReminder }) {
  const { total, paid, balance } = getClientAmounts(client);
  const dueInfo = getDueTimeInfo(client.dueDate);
  const whatsappTarget = getWhatsAppContact(client);
  const [sendingChannel, setSendingChannel] = useState('');

  async function handleQuickSend(channel) {
    setSendingChannel(channel);
    await onSendQuick(client, channel, dueInfo.reminderLevel);
    setSendingChannel('');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onDismiss}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden border border-red-100" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between p-5 bg-red-50 border-b border-red-100">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-red-900">Time Exceeded — Send Reminder</h3>
              <p className="text-xs text-red-700 mt-0.5">
                {dueInfo.label}
                {totalOverdueCount > 1 ? ` · ${totalOverdueCount} overdue clients` : ''}
              </p>
            </div>
          </div>
          <button onClick={onDismiss} className="p-1 rounded-lg text-red-500 hover:bg-red-100" title="Dismiss">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-gray-700">
            <span className="font-semibold text-gray-900">{client.name}</span> has exceeded the due date ({formatDueDateTime(client.dueDate)}) with an unpaid balance. Send a payment reminder now:
          </p>

          <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-xs text-gray-500">Total</p>
              <p className="text-sm font-semibold text-gray-900">₹{total.toLocaleString('en-IN')}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Paid</p>
              <p className="text-sm font-semibold text-green-700">₹{paid.toLocaleString('en-IN')}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Due</p>
              <p className="text-sm font-bold text-red-600">₹{balance.toLocaleString('en-IN')}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {whatsappTarget && (
              <Button
                variant="outline"
                onClick={() => handleQuickSend('whatsapp')}
                loading={sendingChannel === 'whatsapp'}
                disabled={Boolean(sendingChannel)}
                className="justify-center border-green-200 text-green-700 hover:bg-green-50"
              >
                <MessageCircle size={16} className="text-green-600" /> Send WhatsApp
              </Button>
            )}
            {client.email && (
              <Button
                variant="outline"
                onClick={() => handleQuickSend('email')}
                loading={sendingChannel === 'email'}
                disabled={Boolean(sendingChannel)}
                className="justify-center border-blue-200 text-blue-700 hover:bg-blue-50"
              >
                <Mail size={16} className="text-blue-600" /> Send Email
              </Button>
            )}
          </div>

          {!whatsappTarget && !client.email && (
            <p className="text-xs text-red-500">No email or WhatsApp contact is saved for this client yet.</p>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onDismiss}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              Remind Later
            </button>
            <Button size="sm" onClick={() => onOpenReminder(client, dueInfo)}>
              <Send size={14} /> Edit &amp; Send Message
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [reminderClient, setReminderClient] = useState(null);
  const [popupClient, setPopupClient] = useState(null);
  const dismissedIdsRef = useRef(new Set());

  useEffect(() => {
    loadClients(true);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  async function loadClients(triggerPopupOnLoad = false, priorityClient = null) {
    try {
      const { data } = await api.get('/clients?status=pending');
      const pendingClients = (data.clients || []).filter(c => !getClientAmounts(c).isFullyPaid);
      setClients(pendingClients);

      const currentNow = new Date();
      if (priorityClient && !getClientAmounts(priorityClient).isFullyPaid) {
        const dueInfo = getDueTimeInfo(priorityClient.dueDate, currentNow);
        if (dueInfo.isExceeded) {
          dismissedIdsRef.current.delete(priorityClient.id);
          setPopupClient(priorityClient);
          return;
        }
      }

      if (triggerPopupOnLoad) {
        const firstOverdue = pendingClients.find(
          c => getDueTimeInfo(c.dueDate, currentNow).isExceeded && !dismissedIdsRef.current.has(c.id)
        );
        if (firstOverdue) {
          setPopupClient(firstOverdue);
        }
      }
    } catch { /* empty */ } finally {
      setLoading(false);
    }
  }

  async function markAsPaid(clientId) {
    try {
      await api.put(`/clients/${clientId}`, { paid: true });
      setClients(prev => prev.filter(c => c.id !== clientId));
      if (popupClient?.id === clientId) setPopupClient(null);
    } catch { /* empty */ }
  }

  async function handleQuickSend(client, channel, reminderLevel) {
    const level = reminderLevel ?? 1;
    const message = buildReminderMessage(client, level);
    try {
      await api.post('/reminders/send', {
        clientId: client.id,
        channel,
        message,
        level: typeof level === 'number' ? level : 0,
      });
      const url = buildChannelUrl(channel, client, message);
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      dismissedIdsRef.current.add(client.id);
      setPopupClient(null);
    } catch {
      setPopupClient(null);
      setReminderClient({ ...client, reminderLevel: level });
    }
  }

  function handleDismissPopup() {
    if (popupClient) {
      dismissedIdsRef.current.add(popupClient.id);
    }
    setPopupClient(null);
  }

  const totalAmountAll = clients.reduce((sum, c) => sum + getClientAmounts(c).total, 0);
  const totalPaidAll = clients.reduce((sum, c) => sum + getClientAmounts(c).paid, 0);
  const totalOutstanding = clients.reduce((sum, c) => sum + getClientAmounts(c).balance, 0);

  const overdueClients = clients.filter(c => getDueTimeInfo(c.dueDate, now).isExceeded);
  const totalOverdue = overdueClients.reduce((sum, c) => sum + getClientAmounts(c).balance, 0);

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
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Welcome, {user?.fullName?.split(' ')[0]}!
          </h2>
          <p className="text-sm text-gray-500">Manage your clients and collect payments</p>
        </div>
        <Button onClick={() => setShowAddModal(true)}>
          <Plus size={16} /> Add Client
        </Button>
      </div>

      {/* Overdue Alert Banner */}
      {overdueClients.length > 0 && (
        <div className="mb-6 rounded-xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-sm font-semibold text-red-900">
                {overdueClients.length} {overdueClients.length === 1 ? 'client has' : 'clients have'} exceeded the due deadline
              </p>
              <p className="text-xs text-red-700">
                Send a payment reminder via Email or WhatsApp to collect ₹{totalOverdue.toLocaleString('en-IN')}.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="danger"
            onClick={() => setPopupClient(overdueClients[0])}
          >
            <Send size={14} /> Send Reminder
          </Button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          title="Pending Clients"
          value={clients.length}
          subtitle={clients.length > 0 ? `${clients.length - overdueClients.length} on track` : undefined}
          icon={Users}
          color="blue"
        />
        <StatCard
          title="Total Outstanding"
          value={`₹${totalOutstanding.toLocaleString('en-IN')}`}
          subtitle={`₹${totalPaidAll.toLocaleString('en-IN')} paid of ₹${totalAmountAll.toLocaleString('en-IN')}`}
          icon={IndianRupee}
          color="orange"
        />
        <StatCard
          title="Time Exceeded"
          value={overdueClients.length}
          icon={AlertTriangle}
          color="red"
        />
        <StatCard
          title="Overdue Amount"
          value={`₹${totalOverdue.toLocaleString('en-IN')}`}
          icon={Clock}
          color="pink"
        />
      </div>

      {/* Client List */}
      {clients.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="rounded-full bg-primary-50 p-6 w-20 h-20 mx-auto mb-4 flex items-center justify-center">
            <FileText size={32} className="text-primary-400" />
          </div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">Welcome to PayFollowup!</h3>
          <p className="text-gray-500 mb-6">Start managing your clients and collecting payments efficiently.</p>
          <Button onClick={() => setShowAddModal(true)}>
            <Plus size={16} /> Add Your First Client
          </Button>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-100">
                  <th className="p-4">Client</th>
                  <th className="p-4">Amount (Total / Paid / Due)</th>
                  <th className="p-4">Due Time</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {clients.map(client => {
                  const { total, paid, balance } = getClientAmounts(client);
                  const dueInfo = getDueTimeInfo(client.dueDate, now);

                  return (
                    <tr key={client.id} className="hover:bg-gray-50 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm">
                            {client.name?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">{client.name}</p>
                            {client.email && <p className="text-xs text-gray-500">{client.email}</p>}
                            {!client.email && (client.whatsappNumber || client.phone) && (
                              <p className="text-xs text-gray-500">{client.whatsappNumber || client.phone}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="font-semibold text-gray-900">
                          Due: ₹{balance.toLocaleString('en-IN')}
                        </p>
                        <p className="text-xs text-gray-500">
                          Total: ₹{total.toLocaleString('en-IN')} · Paid: ₹{paid.toLocaleString('en-IN')}
                        </p>
                      </td>
                      <td className="p-4">
                        <p className="text-sm text-gray-700">{formatDueDateTime(client.dueDate)}</p>
                        <p className={`text-xs font-medium ${dueInfo.isExceeded ? 'text-red-600' : 'text-green-600'}`}>
                          {dueInfo.label}
                        </p>
                      </td>
                      <td className="p-4">
                        {dueInfo.isExceeded ? (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-red-100 text-red-700">
                            <AlertTriangle size={12} />
                            Time exceeded
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium bg-green-100 text-green-700">
                            On track
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          {dueInfo.isExceeded && (
                            <Button
                              size="sm"
                              variant={dueInfo.reminderLevel === 'manual' ? 'danger' : 'primary'}
                              onClick={() => setReminderClient({ ...client, reminderLevel: dueInfo.reminderLevel })}
                            >
                              <Send size={12} /> Send Message
                            </Button>
                          )}
                          <button
                            onClick={() => markAsPaid(client.id)}
                            className="p-2 rounded-lg text-green-600 hover:bg-green-50 transition-colors"
                            title="Mark as Paid"
                          >
                            <Check size={16} />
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

      {showAddModal && (
        <AddClientModal
          onClose={() => setShowAddModal(false)}
          onSaved={(savedClient) => {
            setShowAddModal(false);
            loadClients(false, savedClient);
          }}
        />
      )}

      {editingClient && (
        <EditClientModal
          client={editingClient}
          onClose={() => setEditingClient(null)}
          onSaved={(savedClient) => {
            setEditingClient(null);
            loadClients(false, savedClient);
          }}
        />
      )}

      {popupClient && (
        <DeadlineExceededPopup
          client={popupClient}
          totalOverdueCount={overdueClients.length}
          onDismiss={handleDismissPopup}
          onSendQuick={handleQuickSend}
          onOpenReminder={(client, dueInfo) => {
            setPopupClient(null);
            setReminderClient({ ...client, reminderLevel: dueInfo.reminderLevel });
          }}
        />
      )}

      {reminderClient && (
        <ReminderModal
          client={reminderClient}
          onClose={() => setReminderClient(null)}
          onSent={() => {
            setReminderClient(null);
            loadClients(false);
          }}
        />
      )}
    </div>
  );
}
