import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import upload from '../middleware/upload.js';
import {
  createWorker, getWorker, getMyProfile, updateWorker, setAvailability,
  uploadWorkPhotos, uploadProfilePhoto,
} from '../controllers/workerController.js';

const router = express.Router();

router.post('/', protect, requireRole('worker'), createWorker);
router.get('/me', protect, requireRole('worker'), getMyProfile); // keep above /:id
router.get('/:id', getWorker);
router.patch('/:id', protect, requireRole('worker'), updateWorker);
router.patch('/:id/availability', protect, requireRole('worker'), setAvailability);
router.post('/:id/photos', protect, requireRole('worker'),
  upload.array('photos', 5), uploadWorkPhotos);
router.post('/:id/profile-photo', protect, requireRole('worker'),
  upload.single('photo'), uploadProfilePhoto);

export default router;
