import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Product from '../models/Product.js';

// keeps the average on the product, so cards can show stars without extra queries
export async function refreshRating(productId) {
  const id = new mongoose.Types.ObjectId(String(productId));
  const [r] = await Review.aggregate([{ $match: { product: id } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Product.updateOne({ _id: id }, { $set: { ratingAvg: r ? Math.round(r.avg * 10) / 10 : 0, ratingCount: r ? r.count : 0 } });
}
