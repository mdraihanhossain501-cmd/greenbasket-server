import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { listUsers, setUserActive, listStores, setStoreActive, listOrders, listTransactions } from '../controllers/admin.controller.js';

const router = Router();
router.use(verifyAuth, requireRole('admin'));

router.get('/users', listUsers);
router.patch('/users/:id/active', setUserActive);
router.get('/stores', listStores);
router.patch('/stores/:id/active', setStoreActive);
router.get('/orders', listOrders);
router.get('/transactions', listTransactions);

export default router;
