import prisma from '../config/db.js';

export async function getStats(req, res) {
  try {
    const userId = req.userId;

    const invoices = await prisma.invoice.findMany({
      where: { userId, archived: false },
      include: { client: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const payments = await prisma.payment.findMany({
      where: { userId },
    });

    const totalInvoiced = invoices.reduce((sum, inv) => sum + inv.amount, 0);
    const totalCollected = payments.reduce((sum, p) => sum + p.amount, 0);
    const totalOutstanding = invoices.reduce((sum, inv) => {
      const balance = inv.amount - inv.amountPaid;
      return sum + (balance > 0 ? balance : 0);
    }, 0);

    const now = new Date();
    const totalOverdue = invoices.reduce((sum, inv) => {
      const balance = inv.amount - inv.amountPaid;
      if (balance > 0 && new Date(inv.dueDate) < now && inv.status !== 'paid' && inv.status !== 'draft') {
        return sum + balance;
      }
      return sum;
    }, 0);

    const draftCount = invoices.filter(inv => inv.status === 'draft').length;

    const totalClients = await prisma.client.count({ where: { userId, archived: false } });

    const recentInvoices = invoices.slice(0, 10).map(inv => ({
      id: inv.id,
      clientName: inv.client.name,
      invoiceNumber: inv.invoiceNumber,
      dueDate: inv.dueDate,
      amount: inv.amount,
      balance: inv.amount - inv.amountPaid,
      status: inv.status,
    }));

    res.json({
      totalInvoiced,
      totalCollected,
      totalOutstanding,
      totalOverdue,
      draftCount,
      totalClients,
      recentInvoices,
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Failed to load dashboard statistics' });
  }
}
