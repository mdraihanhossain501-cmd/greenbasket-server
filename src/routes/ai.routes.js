import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { chat } from '../controllers/ai.controller.js';

const limiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'You are asking a lot of questions! Please wait a few minutes and try again' },
});

const router = Router();
router.post('/chat', limiter, chat);

export default router;
