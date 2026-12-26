import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Store from '../models/Store.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const num = (v) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  'price-asc': { finalPrice: 1, _id: 1 },
  'price-desc': { finalPrice: -1, _id: 1 },
  discount: { discountPercent: -1, _id: 1 },
  name: { name: 1, _id: 1 },
};

/**
 * One aggregation does everything: joins store + category, computes the final price and discount %,
 * applies search/filters, sorts and paginates with $facet.
 * `match` is a raw product-level $match (used by other controllers), `filters` come from the query string.
 */
export async function queryProducts({ match = {}, filters = {}, sort = 'newest', page = 1, limit = 12 } = {}) {
  const { q, category, store, minPrice, maxPrice, inStock, onSale } = filters;

  const early = { isActive: true, ...match };
  if (store && mongoose.isValidObjectId(store)) early.store = new mongoose.Types.ObjectId(store);
  if (inStock && !early.stock) early.stock = { $gt: 0 };

  const late = {};
  if (category) late['category.slug'] = String(category);
  if (minPrice !== undefined || maxPrice !== undefined) {
    late.finalPrice = {};
    if (minPrice !== undefined) late.finalPrice.$gte = minPrice;
    if (maxPrice !== undefined) late.finalPrice.$lte = maxPrice;
  }
  if (onSale) late.discountPercent = { $gt: 0 };

  // every word must match name, description, category or store
  const terms = String(q || '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (terms.length) {
    late.$and = terms.map((t) => {
      const re = new RegExp(escapeRegex(t), 'i');
      return { $or: [{ name: re }, { description: re }, { 'category.name': re }, { 'store.name': re }] };
    });
  }

  const pipeline = [
    { $match: early },
    { $lookup: { from: 'stores', localField: 'store', foreignField: '_id', as: 'store' } },
    { $unwind: '$store' },
    { $match: { 'store.isActive': true } },
    { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category' } },
    { $unwind: '$category' },
    {
      $addFields: {
        finalPrice: { $cond: [{ $gt: ['$discountPrice', 0] }, '$discountPrice', '$price'] },
        discountPercent: {
          $cond: [
            { $gt: ['$discountPrice', 0] },
            { $round: [{ $multiply: [{ $divide: [{ $subtract: ['$price', '$discountPrice'] }, '$price'] }, 100] }, 0] },
            0,
          ],
        },
      },
    },
  ];
  if (Object.keys(late).length) pipeline.push({ $match: late });
  pipeline.push({ $sort: SORTS[sort] || SORTS.newest });
  pipeline.push({
    $facet: {
      items: [
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $project: {
            name: 1, description: 1, image: 1, price: 1, discountPrice: 1, finalPrice: 1, discountPercent: 1,
            unit: 1, stock: 1, lowStockAt: 1, createdAt: 1,
            'category._id': 1, 'category.name': 1, 'category.slug': 1, 'category.icon': 1,
            'store._id': 1, 'store.name': 1, 'store.logo': 1,
          },
        },
      ],
      total: [{ $count: 'n' }],
    },
  });

  const [result] = await Product.aggregate(pipeline);
  const total = result.total[0]?.n || 0;
  return { items: result.items, total, page, pages: Math.max(Math.ceil(total / limit), 1) };
}

async function activeCounts(field) {
  const storeIds = await Store.find({ isActive: true }).distinct('_id');
  const rows = await Product.aggregate([
    { $match: { isActive: true, store: { $in: storeIds } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

export const getProducts = asyncHandler(async (req, res) => {
  const { q, category, store, sort, minPrice, maxPrice, inStock, onSale } = req.query;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 48);

  const result = await queryProducts({
    filters: {
      q: typeof q === 'string' ? q.trim().slice(0, 80) : '',
      category: typeof category === 'string' ? category : '',
      store: typeof store === 'string' ? store : '',
      minPrice: num(minPrice),
      maxPrice: num(maxPrice),
      inStock: inStock === 'true',
      onSale: onSale === 'true',
    },
    sort,
    page,
    limit,
  });
  res.json(result);
});

export const getFeatured = asyncHandler(async (req, res) => {
  const { items } = await queryProducts({ match: { stock: { $gt: 0 } }, sort: 'newest', limit: 8 });
  res.json({ items });
});

export const getOffers = asyncHandler(async (req, res) => {
  const { items } = await queryProducts({ match: { stock: { $gt: 0 } }, filters: { onSale: true }, sort: 'discount', limit: 8 });
  res.json({ items });
});

export const getProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Product not found');

  const { items } = await queryProducts({ match: { _id: new mongoose.Types.ObjectId(id) }, limit: 1 });
  const product = items[0];
  if (!product) throw new ApiError(404, 'Product not found');

  const { items: related } = await queryProducts({
    match: { _id: { $ne: product._id }, category: product.category._id, stock: { $gt: 0 } },
    limit: 4,
  });
  res.json({ product, related });
});

export const getCategories = asyncHandler(async (req, res) => {
  const [categories, counts] = await Promise.all([Category.find().sort('name').lean(), activeCounts('category')]);
  res.json(categories.map((c) => ({ ...c, productCount: counts.get(String(c._id)) || 0 })));
});

export const getStores = asyncHandler(async (req, res) => {
  const [stores, counts] = await Promise.all([Store.find({ isActive: true }).sort('name').lean(), activeCounts('store')]);
  res.json(
    stores.map((s) => ({
      _id: s._id,
      name: s.name,
      logo: s.logo,
      description: s.description,
      address: s.address,
      productCount: counts.get(String(s._id)) || 0,
    }))
  );
});
