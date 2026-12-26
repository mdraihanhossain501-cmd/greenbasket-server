import { Router } from 'express';
import { getProducts, getFeatured, getOffers, getProduct, getCategories, getStores } from '../controllers/catalog.controller.js';

const router = Router();

router.get('/products', getProducts);
router.get('/products/featured', getFeatured);
router.get('/products/offers', getOffers);
router.get('/products/:id', getProduct);
router.get('/categories', getCategories);
router.get('/stores', getStores);

export default router;
