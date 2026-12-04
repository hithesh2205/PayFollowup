import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ledgerSchema, stockItemSchema, voucherSchema } from '../validators/tally.validator.js';
import {
  createLedger, deleteLedger, importClientsAsLedgers, ledgerStatement, listLedgers, updateLedger,
} from '../controllers/tally/ledger.controller.js';
import {
  createStockItem, deleteStockItem, listStockItems, updateStockItem,
} from '../controllers/tally/stock.controller.js';
import {
  createVoucher, deleteVoucher, getNextNumber, getVoucher, listVouchers, updateVoucher,
} from '../controllers/tally/voucher.controller.js';
import {
  getBalanceSheet, getGstSummary, getProfitLoss, getStockSummary, getSummary, getTrialBalance,
} from '../controllers/tally/report.controller.js';

const router = Router();
router.use(authenticate);

router.get('/ledgers', listLedgers);
router.post('/ledgers', validate(ledgerSchema), createLedger);
router.post('/ledgers/import-clients', importClientsAsLedgers);
router.get('/ledgers/:id/statement', ledgerStatement);
router.put('/ledgers/:id', validate(ledgerSchema), updateLedger);
router.delete('/ledgers/:id', deleteLedger);

router.get('/stock-items', listStockItems);
router.post('/stock-items', validate(stockItemSchema), createStockItem);
router.put('/stock-items/:id', validate(stockItemSchema), updateStockItem);
router.delete('/stock-items/:id', deleteStockItem);

router.get('/vouchers', listVouchers);
router.get('/vouchers/next-number', getNextNumber);
router.get('/vouchers/:id', getVoucher);
router.post('/vouchers', validate(voucherSchema), createVoucher);
router.put('/vouchers/:id', validate(voucherSchema), updateVoucher);
router.delete('/vouchers/:id', deleteVoucher);

router.get('/reports/summary', getSummary);
router.get('/reports/trial-balance', getTrialBalance);
router.get('/reports/profit-loss', getProfitLoss);
router.get('/reports/balance-sheet', getBalanceSheet);
router.get('/reports/stock-summary', getStockSummary);
router.get('/reports/gst', getGstSummary);

export default router;
