import prisma from '../config/db.js';

export async function sendReminder(req, res) {
  try {
    const { clientId, channel, message, level } = req.body;

    const client = await prisma.client.findFirst({
      where: { id: clientId, userId: req.userId },
    });
    if (!client) return res.status(404).json({ error: 'Client not found' });

    if (client.paid) {
      return res.status(400).json({ error: 'Client payment is already completed' });
    }

    const reminder = await prisma.reminder.create({
      data: {
        userId: req.userId,
        clientId,
        level: level || 0,
        channel,
        messageContent: message,
      },
    });

    // TODO: Actually send via WhatsApp API or Resend email in Phase 4
    // For now, the reminder is logged in the database

    res.status(201).json({ reminder, message: 'Reminder recorded successfully' });
  } catch (error) {
    console.error('Send reminder error:', error);
    res.status(500).json({ error: 'Failed to send reminder' });
  }
}

export async function listReminders(req, res) {
  try {
    const { clientId } = req.query;
    const where = { userId: req.userId };
    if (clientId) where.clientId = clientId;

    const reminders = await prisma.reminder.findMany({
      where,
      include: { client: { select: { name: true } } },
      orderBy: { sentAt: 'desc' },
    });

    res.json({ reminders });
  } catch (error) {
    console.error('List reminders error:', error);
    res.status(500).json({ error: 'Failed to load reminders' });
  }
}
