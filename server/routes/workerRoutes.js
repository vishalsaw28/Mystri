import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import {
  createWorker, getWorker, getMyProfile, updateWorker, setAvailability,
} from '../controllers/workerController.js';

const router = express.Router();

router.post('/', protect, requireRole('worker'), createWorker);
router.get('/me', protect, requireRole('worker'), getMyProfile); // keep above /:id
router.get('/:id', getWorker);
router.patch('/:id', protect, requireRole('worker'), updateWorker);
router.patch('/:id/availability', protect, requireRole('worker'), setAvailability);

export default router;
