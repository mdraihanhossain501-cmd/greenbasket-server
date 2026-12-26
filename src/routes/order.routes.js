import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { checkout, listMyOrders, getOrderGroup, cancelMyOrder } from '../controllers/order.controller.js';

const router = Router();
router.use(verifyAuth, requireRole('customer'));

router.post('/checkout', checkout);
router.get('/', listMyOrders);
router.get('/group/:tran', getOrderGroup);
router.patch('/:id/cancel', cancelMyOrder);

export default router;
