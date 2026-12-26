import { Router } from 'express';
import { sslSuccess, sslFail, sslCancel } from '../controllers/payment.controller.js';

const router = Router();

router.all('/ssl/success', sslSuccess);
router.all('/ssl/fail', sslFail);
router.all('/ssl/cancel', sslCancel);

export default router;
