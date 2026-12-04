import { z } from 'zod';
import { LEDGER_GROUPS, VOUCHER_TYPES } from '../services/tally/accounting.js';

const optionalText = (max) => z.string().max(max).optional().nullable().or(z.literal(''));
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const ledgerSchema = z.object({
  name: z.string().trim().min(1, 'Ledger name is required').max(200),
  group: z.enum(Object.keys(LEDGER_GROUPS)),
  openingBalance: z.number().min(0).optional().default(0),
  openingSide: z.enum(['Dr', 'Cr']).optional().default('Dr'),
  email: z.string().email('Invalid email').optional().nullable().or(z.literal('')),
  phone: optionalText(20),
  whatsappNumber: optionalText(20),
  gstin: optionalText(15),
  address: optionalText(500),
  state: optionalText(100),
});

export const stockItemSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(200),
  unit: z.string().trim().min(1).max(20).optional().default('Nos'),
  hsn: optionalText(20),
  gstRate: z.number().min(0).max(100).optional().default(18),
  salesRate: z.number().min(0).optional().default(0),
  purchaseRate: z.number().min(0).optional().default(0),
  openingQty: z.number().min(0).optional().default(0),
  openingRate: z.number().min(0).optional().default(0),
});

const voucherItemSchema = z.object({
  stockItemId: objectId.optional().nullable().or(z.literal('')),
  name: z.string().trim().min(1, 'Item name is required').max(200),
  hsn: optionalText(20),
  unit: optionalText(20),
  qty: z.number().positive('Quantity must be positive'),
  rate: z.number().min(0),
  gstRate: z.number().min(0).max(100).optional().default(0),
});

const voucherEntrySchema = z.object({
  ledgerId: objectId,
  side: z.enum(['Dr', 'Cr']),
  amount: z.number().positive('Amount must be positive'),
});

export const voucherSchema = z.object({
  type: z.enum(Object.keys(VOUCHER_TYPES)),
  date: z.string().min(1, 'Date is required'),
  partyLedgerId: objectId.optional().nullable().or(z.literal('')),
  accountLedgerId: objectId.optional().nullable().or(z.literal('')),
  taxType: z.enum(['INTRA', 'INTER']).optional().default('INTRA'),
  items: z.array(voucherItemSchema).max(200).optional().default([]),
  entries: z.array(voucherEntrySchema).max(200).optional().default([]),
  amount: z.number().positive().optional(),
  narration: optionalText(2000),
  dueDate: z.string().optional().nullable().or(z.literal('')),
  trackPayment: z.boolean().optional().default(false),
  againstVoucherId: objectId.optional().nullable().or(z.literal('')),
});
