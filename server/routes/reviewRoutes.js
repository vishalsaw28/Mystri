import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { createReview, getWorkerReviews } from '../controllers/reviewController.js';

const router = express.Router();

router.post('/', protect, requireRole('consumer'), createReview);
router.get('/:workerId', getWorkerReviews);

export default router;
