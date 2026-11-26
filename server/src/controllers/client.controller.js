import prisma from '../config/db.js';

export async function listClients(req, res) {
  try {
    const status = req.query.status;
    const paid = status === 'paid' ? true : status === 'pending' ? false : undefined;

    const clients = await prisma.client.findMany({
      where: { userId: req.userId, ...(paid !== undefined ? { paid } : {}) },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ clients });
  } catch (error) {
    console.error('List clients error:', error);
    res.status(500).json({ error: 'Failed to load clients' });
  }
}

export async function getClient(req, res) {
  try {
    const client = await prisma.client.findFirst({
      where: { id: req.params.id, userId: req.userId },
      include: { reminders: { orderBy: { sentAt: 'desc' } } },
    });
    if (!client) return res.status(404).json({ error: 'Client not found' });
    res.json({ client });
  } catch (error) {
    console.error('Get client error:', error);
    res.status(500).json({ error: 'Failed to load client' });
  }
}

export async function createClient(req, res) {
  try {
    const data = req.validated;
    const amountPaid = data.amountPaid ?? 0;
    const paid = amountPaid >= data.amount;

    const client = await prisma.client.create({
      data: {
        userId: req.userId,
        name: data.name,
        email: data.email || null,
        phone: data.phone || null,
        whatsappNumber: data.whatsappNumber || null,
        amount: data.amount,
        amountPaid,
        paid,
        dueDate: new Date(data.dueDate),
        notes: data.notes || null,
      },
    });
    res.status(201).json({ client });
  } catch (error) {
    console.error('Create client error:', error);
    res.status(500).json({ error: 'Failed to create client' });
  }
}

export async function updateClient(req, res) {
  try {
    const existing = await prisma.client.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });
    if (!existing) return res.status(404).json({ error: 'Client not found' });

    const data = req.validated;
    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email || null;
    if (data.phone !== undefined) updateData.phone = data.phone || null;
    if (data.whatsappNumber !== undefined) updateData.whatsappNumber = data.whatsappNumber || null;
    if (data.dueDate !== undefined) updateData.dueDate = new Date(data.dueDate);
    if (data.notes !== undefined) updateData.notes = data.notes || null;

    const nextAmount = data.amount !== undefined ? data.amount : existing.amount;
    if (data.amount !== undefined) updateData.amount = nextAmount;

    if (data.paid === true) {
      updateData.amountPaid = nextAmount;
      updateData.paid = true;
    } else if (data.paid === false && data.amountPaid === undefined) {
      updateData.amountPaid = 0;
      updateData.paid = false;
    } else {
      const nextAmountPaid = data.amountPaid !== undefined ? data.amountPaid : existing.amountPaid;
      if (nextAmountPaid > nextAmount) {
        return res.status(400).json({ error: 'Amount paid cannot exceed total amount' });
      }
      updateData.amountPaid = nextAmountPaid;
      updateData.paid = nextAmount > 0 && nextAmountPaid >= nextAmount;
    }

    const client = await prisma.client.update({
      where: { id: req.params.id },
      data: updateData,
    });
    res.json({ client });
  } catch (error) {
    console.error('Update client error:', error);
    res.status(500).json({ error: 'Failed to update client' });
  }
}

export async function deleteClient(req, res) {
  try {
    const existing = await prisma.client.findFirst({
      where: { id: req.params.id, userId: req.userId },
    });
    if (!existing) return res.status(404).json({ error: 'Client not found' });

    await prisma.reminder.deleteMany({ where: { clientId: req.params.id } });
    await prisma.client.delete({ where: { id: req.params.id } });
    res.json({ message: 'Client deleted' });
  } catch (error) {
    console.error('Delete client error:', error);
    res.status(500).json({ error: 'Failed to delete client' });
  }
}
