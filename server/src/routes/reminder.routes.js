import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { sendReminder, listReminders } from '../controllers/reminder.controller.js';

const router = Router();

router.use(authenticate);
router.post('/send', sendReminder);
router.get('/', listReminders);

export default router;
