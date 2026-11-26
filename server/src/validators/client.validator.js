import { z } from 'zod';

export const createClientSchema = z.object({
  name: z.string().min(1, 'Client name is required').max(200),
  email: z.string().email('Invalid email').optional().nullable().or(z.literal('')),
  phone: z.string().max(20).optional().nullable().or(z.literal('')),
  whatsappNumber: z.string().max(20).optional().nullable().or(z.literal('')),
  amount: z.number().positive('Amount must be positive'),
  amountPaid: z.number().min(0, 'Amount paid cannot be negative').optional().default(0),
  dueDate: z.string().min(1, 'Due date is required'),
  notes: z.string().max(2000).optional().nullable().or(z.literal('')),
}).refine(data => data.email || data.phone || data.whatsappNumber, {
  message: 'At least one contact method (email, phone, or WhatsApp) is required',
  path: ['email'],
}).refine(data => (data.amountPaid ?? 0) <= data.amount, {
  message: 'Amount paid cannot exceed total amount',
  path: ['amountPaid'],
});

export const updateClientSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().max(20).optional().nullable().or(z.literal('')),
  whatsappNumber: z.string().max(20).optional().nullable().or(z.literal('')),
  amount: z.number().positive().optional(),
  amountPaid: z.number().min(0).optional(),
  dueDate: z.string().optional(),
  paid: z.boolean().optional(),
  notes: z.string().max(2000).optional().nullable().or(z.literal('')),
});
