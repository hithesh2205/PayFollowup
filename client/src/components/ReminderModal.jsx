import { useState } from 'react';
import { X, Mail, MessageCircle, Phone, ExternalLink } from 'lucide-react';
import api from '../services/api';
import Button from './ui/Button';
import {
  buildChannelUrl,
  buildReminderMessage,
  getClientAmounts,
  getDueTimeInfo,
  getWhatsAppContact,
} from '../utils/clientStatus';

function getLevelLabel(level) {
  if (level === 1) return 'Gentle Reminder';
  if (level === 2) return 'Firm Reminder';
  if (level === 3) return 'Final Reminder';
  if (level === 'manual') return 'Manual Follow-up';
  return 'Payment Reminder';
}

function getLevelColor(level) {
  if (level === 1) return 'bg-blue-100 text-blue-700';
  if (level === 2) return 'bg-orange-100 text-orange-700';
  if (level === 3) return 'bg-red-100 text-red-700';
  return 'bg-red-200 text-red-800';
}

export default function ReminderModal({ client, initialChannel = '', onClose, onSent }) {
  const dueInfo = getDueTimeInfo(client.dueDate);
  const level = client.reminderLevel ?? dueInfo.reminderLevel ?? 1;
  const isManual = level === 'manual';
  const { total, paid, balance } = getClientAmounts(client);
  const whatsappTarget = getWhatsAppContact(client);

  const [message, setMessage] = useState(buildReminderMessage(client, level));
  const [sending, setSending] = useState(false);
  const [channel, setChannel] = useState(initialChannel);
  const [sentUrl, setSentUrl] = useState(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSend(selectedChannel) {
    setSending(true);
    setChannel(selectedChannel);
    setError('');
    try {
      await api.post('/reminders/send', {
        clientId: client.id,
        channel: selectedChannel,
        message,
        level: typeof level === 'number' ? level : 0,
      });

      const url = buildChannelUrl(selectedChannel, client, message);
      setSentUrl(url);
      setSent(true);

      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to log reminder.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {isManual ? 'Manual Follow-up' : 'Send Payment Reminder'}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${getLevelColor(level)}`}>
                {getLevelLabel(level)}
              </span>
              {dueInfo.isExceeded && (
                <span className="text-xs text-red-600 font-medium">{dueInfo.label}</span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>

        <div className="p-5">
          <div className="mb-4 rounded-lg bg-gray-50 p-3 border border-gray-100">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold">
                {client.name?.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 truncate">{client.name}</p>
                <p className="text-sm text-gray-600">
                  Due: <span className="font-semibold text-gray-900">₹{balance.toLocaleString('en-IN')}</span>
                  <span className="text-xs text-gray-500 ml-2">
                    (Total: ₹{total.toLocaleString('en-IN')} · Paid: ₹{paid.toLocaleString('en-IN')})
                  </span>
                </p>
              </div>
            </div>
          </div>

          {sent ? (
            <div className="text-center py-6">
              <div className="rounded-full bg-green-50 p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
                {channel === 'whatsapp' ? (
                  <MessageCircle size={28} className="text-green-600" />
                ) : (
                  <Mail size={28} className="text-blue-600" />
                )}
              </div>
              <h4 className="text-lg font-semibold text-gray-900 mb-1">
                {channel === 'whatsapp' ? 'WhatsApp Reminder Ready!' : 'Email Reminder Ready!'}
              </h4>
              <p className="text-sm text-gray-500 mb-4">
                Reminder has been recorded and your {channel === 'whatsapp' ? 'WhatsApp' : 'email'} app was opened with the message.
              </p>
              <div className="flex items-center justify-center gap-3">
                {sentUrl && (
                  <a
                    href={sentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <ExternalLink size={14} /> Open {channel === 'whatsapp' ? 'WhatsApp' : 'Email'} Again
                  </a>
                )}
                <Button onClick={onSent || onClose}>Done</Button>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
                  {error}
                </div>
              )}

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Message (edit before sending)</label>
                <textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  rows={8}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
              </div>

              <p className="text-sm font-medium text-gray-700 mb-3">Send message via:</p>
              <div className="grid grid-cols-2 gap-3">
                {whatsappTarget && (
                  <Button
                    variant="outline"
                    onClick={() => handleSend('whatsapp')}
                    loading={sending && channel === 'whatsapp'}
                    disabled={sending}
                    className="justify-center border-green-200 text-green-700 hover:bg-green-50"
                  >
                    <MessageCircle size={16} className="text-green-600" /> WhatsApp
                  </Button>
                )}
                {client.email && (
                  <Button
                    variant="outline"
                    onClick={() => handleSend('email')}
                    loading={sending && channel === 'email'}
                    disabled={sending}
                    className="justify-center border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <Mail size={16} className="text-blue-600" /> Email
                  </Button>
                )}
              </div>

              {!whatsappTarget && !client.email && (
                <p className="text-sm text-red-500 mt-2">
                  No email or WhatsApp/phone number available. Edit this client to add contact details.
                </p>
              )}

              {client.phone && (
                <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs text-gray-500">Or call directly:</span>
                  <a
                    href={`tel:${client.phone}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 text-sm text-gray-700 hover:bg-gray-200"
                  >
                    <Phone size={14} /> {client.phone}
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
