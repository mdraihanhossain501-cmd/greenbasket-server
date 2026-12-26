import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { requireStore } from '../middleware/store.js';
import { customerStats, managerStats, adminStats } from '../controllers/stats.controller.js';

const router = Router();

router.get('/customer', verifyAuth, requireRole('customer'), customerStats);
router.get('/manager', verifyAuth, requireRole('manager'), requireStore, managerStats);
router.get('/admin', verifyAuth, requireRole('admin'), adminStats);

export default router;
