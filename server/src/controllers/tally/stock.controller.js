import prisma from '../../config/db.js';
import { stockSummary } from '../../services/tally/accounting.js';

function cleanItem(data) {
  return {
    name: data.name,
    unit: data.unit || 'Nos',
    hsn: data.hsn || null,
    gstRate: data.gstRate ?? 18,
    salesRate: data.salesRate ?? 0,
    purchaseRate: data.purchaseRate ?? 0,
    openingQty: data.openingQty ?? 0,
    openingRate: data.openingRate ?? 0,
  };
}

export async function listStockItems(req, res) {
  try {
    const [items, vouchers] = await Promise.all([
      prisma.stockItem.findMany({ where: { userId: req.userId }, orderBy: { name: 'asc' } }),
      prisma.voucher.findMany({
        where: { userId: req.userId, type: { in: ['SALES', 'PURCHASE'] } },
        select: { type: true, items: true },
      }),
    ]);
    const summary = new Map(stockSummary(items, vouchers).map(s => [s.id, s]));
    res.json({
      items: items.map(i => ({
        ...i,
        closingQty: summary.get(i.id)?.closingQty ?? i.openingQty,
        closingValue: summary.get(i.id)?.closingValue ?? 0,
      })),
    });
  } catch (error) {
    console.error('List stock items error:', error);
    res.status(500).json({ error: 'Failed to load stock items' });
  }
}

export async function createStockItem(req, res) {
  try {
    const data = cleanItem(req.validated);
    const clash = await prisma.stockItem.findFirst({
      where: { userId: req.userId, name: { equals: data.name, mode: 'insensitive' } },
    });
    if (clash) return res.status(400).json({ error: 'A stock item with this name already exists' });

    const item = await prisma.stockItem.create({ data: { userId: req.userId, ...data } });
    res.status(201).json({ item });
  } catch (error) {
    console.error('Create stock item error:', error);
    res.status(500).json({ error: 'Failed to create stock item' });
  }
}

export async function updateStockItem(req, res) {
  try {
    const existing = await prisma.stockItem.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: 'Stock item not found' });

    const data = cleanItem(req.validated);
    const clash = await prisma.stockItem.findFirst({
      where: {
        userId: req.userId,
        id: { not: existing.id },
        name: { equals: data.name, mode: 'insensitive' },
      },
    });
    if (clash) return res.status(400).json({ error: 'A stock item with this name already exists' });

    const item = await prisma.stockItem.update({ where: { id: existing.id }, data });
    res.json({ item });
  } catch (error) {
    console.error('Update stock item error:', error);
    res.status(500).json({ error: 'Failed to update stock item' });
  }
}

export async function deleteStockItem(req, res) {
  try {
    const existing = await prisma.stockItem.findFirst({ where: { id: req.params.id, userId: req.userId } });
    if (!existing) return res.status(404).json({ error: 'Stock item not found' });

    const used = await prisma.voucher.count({
      where: { userId: req.userId, items: { some: { stockItemId: existing.id } } },
    });
    if (used > 0) {
      return res.status(400).json({ error: `This item is used in ${used} voucher(s). Delete those first.` });
    }

    await prisma.stockItem.delete({ where: { id: existing.id } });
    res.json({ message: 'Stock item deleted' });
  } catch (error) {
    console.error('Delete stock item error:', error);
    res.status(500).json({ error: 'Failed to delete stock item' });
  }
}
