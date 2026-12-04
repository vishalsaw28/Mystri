import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { createReport } from '../controllers/reportController.js';

const router = express.Router();

router.post('/', protect, requireRole('consumer'), createReport);

export default router;
