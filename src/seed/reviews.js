import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import Order from '../models/Order.js';
import Review from '../models/Review.js';
import { refreshRating } from '../services/rating.js';

const COMMENTS = {
  5: ['Super fresh and well packed. Will order again!', 'Excellent quality, arrived on time.', 'Exactly as described, great value.', 'Best I have bought online, highly recommended.'],
  4: ['Good quality and fair price.', 'Fresh and tasty, delivery was a little late.', 'Nice product, packaging could be better.'],
  3: ['Average quality for the price.', 'Okay, but I have had better.'],
  2: ['Not as fresh as I hoped.'],
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

await connectDB();

const orders = await Order.find({ status: 'delivered', groupId: /^DEMO/ }).lean();
if (!orders.length) {
  console.error('No delivered demo orders found. Run "npm run seed:orders" first.');
  process.exit(1);
}

const touched = new Set();
let created = 0;
for (const o of orders) {
  for (const it of o.items) {
    if (Math.random() > 0.65) continue;
    const rating = pick([5, 5, 5, 4, 4, 4, 3, 2]);
    const res = await Review.updateOne(
      { product: it.product, user: o.customer },
      { $setOnInsert: { rating, comment: pick(COMMENTS[rating]) } },
      { upsert: true }
    );
    if (res.upsertedCount) created += 1;
    touched.add(String(it.product));
  }
}
for (const id of touched) await refreshRating(id);

console.log(`Seeded ${created} reviews across ${touched.size} products`);
await mongoose.disconnect();
