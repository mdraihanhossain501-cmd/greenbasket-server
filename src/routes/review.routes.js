import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { listReviews, myReview, saveReview, deleteReview } from '../controllers/review.controller.js';

const router = Router();

router.get('/product/:id', listReviews);
router.get('/product/:id/mine', verifyAuth, requireRole('customer'), myReview);
router.put('/product/:id', verifyAuth, requireRole('customer'), saveReview);
router.delete('/product/:id', verifyAuth, requireRole('customer'), deleteReview);

export default router;
