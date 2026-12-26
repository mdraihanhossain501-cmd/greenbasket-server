import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { refreshRating } from '../services/rating.js';

const oid = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Product not found');
  return new mongoose.Types.ObjectId(id);
};

const hasReceived = (customer, product) => Order.exists({ customer, status: 'delivered', 'items.product': product });

export const listReviews = asyncHandler(async (req, res) => {
  const product = oid(req.params.id);
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 5, 1), 20);

  const [groups, items, total] = await Promise.all([
    Review.aggregate([{ $match: { product } }, { $group: { _id: '$rating', count: { $sum: 1 } } }]),
    Review.find({ product }).sort('-createdAt').skip((page - 1) * limit).limit(limit).populate('user', 'name photoURL').lean(),
    Review.countDocuments({ product }),
  ]);

  const distribution = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: groups.find((g) => g._id === stars)?.count || 0 }));
  const count = distribution.reduce((s, d) => s + d.count, 0);
  const average = count ? Math.round((distribution.reduce((s, d) => s + d.stars * d.count, 0) / count) * 10) / 10 : 0;

  res.json({ summary: { average, count, distribution }, items, page, pages: Math.max(Math.ceil(total / limit), 1) });
});

export const myReview = asyncHandler(async (req, res) => {
  const product = oid(req.params.id);
  const [review, received] = await Promise.all([Review.findOne({ product, user: req.user._id }).lean(), hasReceived(req.user._id, product)]);
  res.json({ review, canReview: Boolean(received) });
});

export const saveReview = asyncHandler(async (req, res) => {
  const product = oid(req.params.id);
  const rating = Number(req.body.rating);
  const comment = String(req.body.comment ?? '').trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, 'Please choose a rating from 1 to 5');
  if (comment.length > 500) throw new ApiError(400, 'Please keep your review under 500 characters');
  if (!(await Product.exists({ _id: product }))) throw new ApiError(404, 'Product not found');
  if (!(await hasReceived(req.user._id, product))) throw new ApiError(403, 'You can review a product after it has been delivered to you');

  const review = await Review.findOneAndUpdate(
    { product, user: req.user._id },
    { $set: { rating, comment } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  await refreshRating(product);
  res.status(201).json({ review });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const product = oid(req.params.id);
  await Review.deleteOne({ product, user: req.user._id });
  await refreshRating(product);
  res.json({ message: 'Review deleted' });
});
