import { Router } from 'express';
import { verifyAuth, requireRole } from '../middleware/auth.js';
import { requireStore } from '../middleware/store.js';
import {
  getMyStore, createStore, updateStore,
  listMyProducts, createProduct, updateProduct, deleteProduct,
} from '../controllers/manager.controller.js';

const router = Router();
router.use(verifyAuth, requireRole('manager'));

router.get('/store', getMyStore);
router.post('/store', createStore);
router.patch('/store', requireStore, updateStore);

router.get('/products', requireStore, listMyProducts);
router.post('/products', requireStore, createProduct);
router.patch('/products/:id', requireStore, updateProduct);
router.delete('/products/:id', requireStore, deleteProduct);

export default router;
