import express from 'express';
import { searchWorkers, getSkills } from '../controllers/searchController.js';

const router = express.Router();

router.get('/', searchWorkers);
router.get('/skills', getSkills);

export default router;
