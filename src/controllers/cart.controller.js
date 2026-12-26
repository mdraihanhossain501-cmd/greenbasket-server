import mongoose from 'mongoose';
import Cart from '../models/Cart.js';
import Product from '../models/Product.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { unitPrice, deliveryConfig } from '../utils/pricing.js';

const MAX_QTY = 20;
const isLive = (p) => p && p.isActive && p.store && p.store.isActive;

const parseQty = (v, fallback) => {
  const n = Math.floor(Number(v ?? fallback));
  if (!Number.isFinite(n) || n < 1) throw new ApiError(400, 'Quantity must be at least 1');
  return n;
};

const loadLiveProduct = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Product not found');
  const product = await Product.findById(id).populate('store', 'isActive');
  if (!isLive(product)) throw new ApiError(404, 'This product is no longer available');
  return product;
};

export const getCart = asyncHandler(async (req, res) => {
  const cart = await Cart.findOne({ user: req.user._id }).populate({
    path: 'items.product',
    populate: { path: 'store', select: 'name isActive' },
  });

  let items = [];
  if (cart) {
    const live = cart.items.filter((i) => isLive(i.product));
    items = live.map((i) => ({
      quantity: i.quantity,
      product: {
        _id: i.product._id,
        name: i.product.name,
        image: i.product.image,
        unit: i.product.unit,
        price: i.product.price,
        discountPrice: i.product.discountPrice,
        finalPrice: unitPrice(i.product),
        stock: i.product.stock,
        store: { _id: i.product.store._id, name: i.product.store.name },
      },
    }));

    // silently drop products that were deleted or hidden
    if (live.length !== cart.items.length) {
      cart.items = items.map((i) => ({ product: i.product._id, quantity: i.quantity }));
      await cart.save();
    }
  }
  res.json({ items, delivery: deliveryConfig() });
});

export const addToCart = asyncHandler(async (req, res) => {
  const qty = parseQty(req.body.quantity, 1);
  const product = await loadLiveProduct(req.body.productId);
  const available = Math.min(product.stock, MAX_QTY);
  if (available <= 0) throw new ApiError(400, 'This product is out of stock');

  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
  const existing = cart.items.find((i) => String(i.product) === String(product._id));
  const next = (existing?.quantity || 0) + qty;
  if (next > available) {
    throw new ApiError(400, `Only ${available} available${existing ? ` (you already have ${existing.quantity} in your cart)` : ''}`);
  }

  if (existing) existing.quantity = next;
  else cart.items.push({ product: product._id, quantity: next });
  await cart.save();
  res.status(201).json({ message: 'Added to cart' });
});

export const setQuantity = asyncHandler(async (req, res) => {
  const qty = parseQty(req.body.quantity);
  const product = await loadLiveProduct(req.params.productId);
  const available = Math.min(product.stock, MAX_QTY);
  if (available <= 0) throw new ApiError(400, 'This product is out of stock');
  if (qty > available) throw new ApiError(400, `Only ${available} available`);

  const result = await Cart.updateOne(
    { user: req.user._id, 'items.product': product._id },
    { $set: { 'items.$.quantity': qty } }
  );
  if (!result.matchedCount) throw new ApiError(404, 'Item is not in your cart');
  res.json({ message: 'Cart updated' });
});

export const removeItem = asyncHandler(async (req, res) => {
  await Cart.updateOne({ user: req.user._id }, { $pull: { items: { product: req.params.productId } } });
  res.json({ message: 'Item removed' });
});

export const clearCart = asyncHandler(async (req, res) => {
  await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
  res.json({ message: 'Cart cleared' });
});
