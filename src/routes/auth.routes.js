import { Router } from 'express';
import { register, login, googleAuth, logout, me } from '../controllers/auth.controller.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/google', googleAuth);
router.post('/logout', logout);
router.get('/me', me);

export default router;
