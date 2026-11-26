/**
 * Shared helpers for client payment amounts, due dates/times, statuses,
 * and reminder links.
 */

export function getClientAmounts(client) {
  const total = Number(client?.amount) || 0;
  const paid = Number(client?.amountPaid) || 0;
  const balance = Math.max(0, total - paid);
  const isFullyPaid = Boolean(client?.paid) || (total > 0 && paid >= total);
  return { total, paid, balance, isFullyPaid };
}

export function getDueTimeInfo(dueDateValue, now = new Date()) {
  if (!dueDateValue) {
    return {
      isValid: false,
      isExceeded: false,
      diffMs: 0,
      overdueDays: 0,
      reminderLevel: null,
      shortDuration: '',
      label: 'No due date',
    };
  }

  const due = new Date(dueDateValue);
  if (Number.isNaN(due.getTime())) {
    return {
      isValid: false,
      isExceeded: false,
      diffMs: 0,
      overdueDays: 0,
      reminderLevel: null,
      shortDuration: '',
      label: 'Invalid Date',
    };
  }

  const diffMs = due.getTime() - now.getTime();
  const isExceeded = diffMs < 0;
  const absMs = Math.abs(diffMs);

  const totalMinutes = Math.floor(absMs / (1000 * 60));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let shortDuration;
  if (days > 0) {
    shortDuration = hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  } else if (hours > 0) {
    shortDuration = minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  } else {
    shortDuration = `${Math.max(1, minutes)}m`;
  }

  const overdueDays = isExceeded ? Math.max(1, Math.ceil(absMs / (1000 * 60 * 60 * 24))) : 0;

  let reminderLevel = null;
  if (isExceeded) {
    if (overdueDays <= 5) reminderLevel = 1;
    else if (overdueDays <= 8) reminderLevel = 2;
    else if (overdueDays <= 10) reminderLevel = 3;
    else reminderLevel = 'manual';
  }

  return {
    isValid: true,
    isExceeded,
    diffMs,
    overdueDays,
    reminderLevel,
    shortDuration,
    label: isExceeded ? `${shortDuration} exceeded` : `${shortDuration} left`,
  };
}

export function formatDueDateTime(dueDateValue) {
  const due = new Date(dueDateValue);
  if (!dueDateValue || Number.isNaN(due.getTime())) return 'Invalid Date';

  const datePart = due.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = due.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return `${datePart}, ${timePart}`;
}

export function toLocalDateInputValue(dueDateValue) {
  const due = new Date(dueDateValue);
  if (!dueDateValue || Number.isNaN(due.getTime())) return '';
  const year = due.getFullYear();
  const month = String(due.getMonth() + 1).padStart(2, '0');
  const day = String(due.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toLocalTimeInputValue(dueDateValue) {
  const due = new Date(dueDateValue);
  if (!dueDateValue || Number.isNaN(due.getTime())) return '23:59';
  const hours = String(due.getHours()).padStart(2, '0');
  const minutes = String(due.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function combineLocalDateAndTime(dateStr, timeStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hours, minutes] = (timeStr || '23:59').split(':').map(Number);
  return new Date(year, month - 1, day, hours || 0, minutes || 0, 0, 0).toISOString();
}

export function buildReminderMessage(client, level) {
  const name = client.name;
  const { total, paid, balance } = getClientAmounts(client);
  const balanceStr = `₹${balance.toLocaleString('en-IN')}`;
  const totalStr = `₹${total.toLocaleString('en-IN')}`;
  const paidStr = `₹${paid.toLocaleString('en-IN')}`;
  const dueDate = formatDueDateTime(client.dueDate);

  const paidNote = paid > 0 ? ` (₹${paidStr.replace('₹', '')} paid out of ${totalStr})` : '';

  if (level === 1 || !level) {
    return `Hello ${name},\n\nHope you're doing well!\n\nThis is a reminder regarding your pending payment of ${balanceStr}${paidNote}, which was due on ${dueDate}.\n\nKindly arrange the payment at your earliest convenience.\n\nThank you!`;
  }
  if (level === 2) {
    return `Hello ${name},\n\nWe would like to follow up regarding the pending payment of ${balanceStr}${paidNote}, which exceeded the due time (${dueDate}).\n\nKindly arrange the payment at the earliest and share an expected payment date.\n\nThank you.`;
  }
  if (level === 3) {
    return `Hello ${name},\n\nThis is a final follow-up regarding the pending payment of ${balanceStr}${paidNote}, which remains outstanding.\n\nPlease arrange the payment promptly or let us know if there are any concerns.\n\nThank you.`;
  }
  return `Hello ${name},\n\nPayment of ${balanceStr}${paidNote} (due on ${dueDate}) has exceeded its deadline.\n\nPlease arrange the payment immediately or contact us to discuss.`;
}

export function getWhatsAppContact(client) {
  return client?.whatsappNumber || client?.phone || '';
}

export function buildChannelUrl(channel, client, message) {
  if (channel === 'whatsapp') {
    const number = getWhatsAppContact(client).replace(/[^0-9]/g, '');
    if (!number) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }
  if (channel === 'email') {
    if (!client?.email) return null;
    const { balance } = getClientAmounts(client);
    const subject = `Payment Reminder: ₹${balance.toLocaleString('en-IN')} pending`;
    return `mailto:${client.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  }
  return null;
}
