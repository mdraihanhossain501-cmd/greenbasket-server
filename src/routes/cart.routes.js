import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { getCart, addToCart, setQuantity, removeItem, clearCart } from '../controllers/cart.controller.js';

const router = Router();
router.use(verifyAuth, requireRole('customer'));

router.get('/', getCart);
router.post('/', addToCart);
router.delete('/', clearCart);
router.patch('/:productId', setQuantity);
router.delete('/:productId', removeItem);

export default router;
