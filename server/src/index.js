import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import env from './config/env.js';
import prisma from './config/db.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import authRoutes from './routes/auth.routes.js';
import clientRoutes from './routes/client.routes.js';
import reminderRoutes from './routes/reminder.routes.js';
import tallyRoutes from './routes/tally.routes.js';

const app = express();

app.use(helmet());
app.use(cors({
  origin: env.CLIENT_URL,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(morgan('dev'));
app.use('/api', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/tally', tallyRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

async function normalizeLegacyClients() {
  try {
    await prisma.$runCommandRaw({
      update: 'clients',
      updates: [
        {
          q: {
            $or: [
              { dueDate: { $exists: false } },
              { amount: { $exists: false } },
              { amountPaid: { $exists: false } },
              { paid: { $exists: false } },
            ],
          },
          u: [
            {
              $set: {
                dueDate: { $ifNull: ['$dueDate', { $ifNull: ['$createdAt', '$$NOW'] }] },
                amount: { $ifNull: ['$amount', 0] },
                amountPaid: { $ifNull: ['$amountPaid', 0] },
                paid: { $ifNull: ['$paid', false] },
              },
            },
          ],
          multi: true,
        },
      ],
    });
  } catch (error) {
    console.warn('Legacy client normalization skipped:', error.message);
  }
}

normalizeLegacyClients().then(() => {
  app.listen(env.PORT, () => {
    console.log(`PayFollowup server running on http://localhost:${env.PORT}`);
  });
});
