import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { register, login, googleAuth, logout, me } from '../controllers/auth.controller.js';

// slows down password guessing: 10 failed attempts per email every 15 minutes
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.body?.email || 'unknown').toLowerCase(),
  message: { message: 'Too many failed attempts. Please try again in 15 minutes' },
});

const router = Router();

router.post('/register', register);
router.post('/login', loginLimiter, login);
router.post('/google', googleAuth);
router.post('/logout', logout);
router.get('/me', me);

export default router;
