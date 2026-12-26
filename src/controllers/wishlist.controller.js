import mongoose from 'mongoose';
import Wishlist from '../models/Wishlist.js';
import Product from '../models/Product.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { queryProducts } from './catalog.controller.js';

export const getWishlist = asyncHandler(async (req, res) => {
  const wishlist = await Wishlist.findOne({ user: req.user._id }).lean();
  const saved = wishlist?.products || [];
  if (!saved.length) return res.json({ ids: [], items: [] });

  // only products that are still on sale come back
  const { items } = await queryProducts({ match: { _id: { $in: saved } }, limit: 100 });
  res.json({ ids: items.map((p) => String(p._id)), items });
});

export const addToWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  if (!mongoose.isValidObjectId(productId) || !(await Product.exists({ _id: productId, isActive: true }))) {
    throw new ApiError(404, 'Product not found');
  }
  await Wishlist.updateOne({ user: req.user._id }, { $addToSet: { products: productId } }, { upsert: true });
  res.status(201).json({ message: 'Saved to wishlist' });
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
  await Wishlist.updateOne({ user: req.user._id }, { $pull: { products: req.params.productId } });
  res.json({ message: 'Removed from wishlist' });
});
