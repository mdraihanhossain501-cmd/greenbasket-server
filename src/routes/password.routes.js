import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { forgotPassword, resetPassword } from '../controllers/password.controller.js';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again in a few minutes.' },
});

const router = Router();
router.post('/forgot', limiter, forgotPassword);
router.post('/reset', limiter, resetPassword);

export default router;
