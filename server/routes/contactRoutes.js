import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import {
  createContact, updateContactStatus, myContacts, workerContacts,
} from '../controllers/contactController.js';

const router = express.Router();

router.post('/', protect, requireRole('consumer'), createContact);
router.get('/mine', protect, requireRole('consumer'), myContacts);
router.get('/worker', protect, requireRole('worker'), workerContacts);
router.patch('/:id/status', protect, updateContactStatus);

export default router;
