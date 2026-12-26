import { Router } from 'express';
import { verifyAuth } from '../middleware/auth.js';
import { imageUpload, uploadImage } from '../controllers/upload.controller.js';

const router = Router();

router.post('/', verifyAuth, imageUpload.single('image'), uploadImage);

export default router;
