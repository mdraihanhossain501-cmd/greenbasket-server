import { Router } from 'express';
import { verifyAuth } from '../middleware/auth.js';
import { updateProfile, changePassword } from '../controllers/account.controller.js';

const router = Router();
router.use(verifyAuth);

router.patch('/profile', updateProfile);
router.patch('/password', changePassword);

export default router;
