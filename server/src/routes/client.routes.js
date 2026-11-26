import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createClientSchema, updateClientSchema } from '../validators/client.validator.js';
import { listClients, getClient, createClient, updateClient, deleteClient } from '../controllers/client.controller.js';

const router = Router();

router.use(authenticate);
router.get('/', listClients);
router.get('/:id', getClient);
router.post('/', validate(createClientSchema), createClient);
router.put('/:id', validate(updateClientSchema), updateClient);
router.delete('/:id', deleteClient);

export default router;
