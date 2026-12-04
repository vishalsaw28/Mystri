import express from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import {
  pendingWorkers, verifyWorker, suspendWorker, listReports, updateReport, stats,
} from '../controllers/adminController.js';

const router = express.Router();

router.use(protect, requireRole('admin')); // every admin route is protected

router.get('/stats', stats);
router.get('/workers/pending', pendingWorkers);
router.patch('/workers/:id/verify', verifyWorker);
router.patch('/workers/:id/suspend', suspendWorker);
router.get('/reports', listReports);
router.patch('/reports/:id', updateReport);

export default router;
