import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { requireStore } from '../middleware/store.js';
import { listStoreOrders, updateOrderStatus } from '../controllers/managerOrder.controller.js';

const router = Router();
router.use(verifyAuth, requireRole('manager'), requireStore);

router.get('/', listStoreOrders);
router.patch('/:id/status', updateOrderStatus);

export default router;
