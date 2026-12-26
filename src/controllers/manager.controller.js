import mongoose from 'mongoose';
import Store from '../models/Store.js';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const STORE_FIELDS = ['name', 'description', 'logo', 'address'];
const PRODUCT_FIELDS = ['name', 'description', 'image', 'category', 'price', 'discountPrice', 'unit', 'stock', 'lowStockAt', 'isActive'];

const pick = (obj = {}, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const assertCategory = async (id) => {
  if (!mongoose.isValidObjectId(id) || !(await Category.exists({ _id: id }))) {
    throw new ApiError(400, 'Please choose a valid category');
  }
};

export const getMyStore = asyncHandler(async (req, res) => {
  const store = await Store.findOne({ manager: req.user._id });
  res.json({ store });
});

export const createStore = asyncHandler(async (req, res) => {
  if (await Store.exists({ manager: req.user._id })) throw new ApiError(409, 'You already have a store');
  const store = await Store.create({ ...pick(req.body, STORE_FIELDS), manager: req.user._id });
  res.status(201).json({ store });
});

export const updateStore = asyncHandler(async (req, res) => {
  Object.assign(req.store, pick(req.body, STORE_FIELDS));
  await req.store.save();
  res.json({ store: req.store });
});

export const listMyProducts = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);
  const filter = { store: req.store._id };
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');

  const [items, total] = await Promise.all([
    Product.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit).populate('category', 'name slug icon').lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
});

export const createProduct = asyncHandler(async (req, res) => {
  const data = pick(req.body, PRODUCT_FIELDS);
  await assertCategory(data.category);
  const product = await Product.create({ ...data, store: req.store._id });
  res.status(201).json({ product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, store: req.store._id });
  if (!product) throw new ApiError(404, 'Product not found');

  const data = pick(req.body, PRODUCT_FIELDS);
  if (data.category !== undefined) await assertCategory(data.category);
  Object.assign(product, data);
  await product.save();
  res.json({ product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const result = await Product.deleteOne({ _id: req.params.id, store: req.store._id });
  if (!result.deletedCount) throw new ApiError(404, 'Product not found');
  res.json({ message: 'Product deleted' });
});
