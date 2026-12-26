import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Store from '../models/Store.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { round2, unitPrice, deliveryFor } from '../utils/pricing.js';

await connectDB();

const customers = await User.find({ email: { $in: ['customer@greenbasket.com', 'customer2@greenbasket.com'] } });
const stores = await Store.find({ isActive: true });
if (!customers.length || !stores.length) {
  console.error('Run "npm run seed:customers" and "npm run seed:demo" first.');
  process.exit(1);
}

const productsByStore = new Map();
for (const s of stores) productsByStore.set(String(s._id), await Product.find({ store: s._id, isActive: true }).lean());

await Order.deleteMany({ groupId: /^DEMO/ });

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const HOUR = 3600000;
const DAY = 24 * HOUR;
const FLOW = ['pending', 'confirmed', 'processing', 'out_for_delivery', 'delivered'];
const NOTES = { pending: 'Order placed', confirmed: 'Updated by the store', processing: 'Updated by the store', out_for_delivery: 'Updated by the store', delivered: 'Updated by the store', cancelled: 'Cancelled' };

let n = 0;
for (let i = 0; i < 64; i++) {
  const customer = pick(customers);
  const store = pick(stores);
  const pool = [...productsByStore.get(String(store._id))].sort(() => Math.random() - 0.5).slice(0, rand(1, 3));
  if (!pool.length) continue;

  const ageDays = Math.floor(Math.pow(Math.random(), 1.6) * 170); // more orders in recent months
  const createdAt = new Date(Date.now() - ageDays * DAY - rand(0, 20) * HOUR);

  let status;
  if (ageDays <= 2) status = pick(['pending', 'confirmed', 'processing', 'out_for_delivery']);
  else status = Math.random() < 0.12 ? 'cancelled' : 'delivered';

  const paymentMethod = Math.random() < 0.4 ? 'online' : 'cod';
  let paymentStatus;
  if (status === 'cancelled') paymentStatus = paymentMethod === 'online' ? 'failed' : 'cancelled';
  else if (status === 'delivered') paymentStatus = 'paid';
  else paymentStatus = paymentMethod === 'online' ? 'paid' : 'pending';

  const path = status === 'cancelled' ? ['pending', 'cancelled'] : FLOW.slice(0, FLOW.indexOf(status) + 1);
  let t = createdAt.getTime();
  const history = path.map((s, k) => {
    if (k > 0) t += rand(2, 10) * HOUR;
    return { status: s, note: s === 'pending' ? 'Order placed' : NOTES[s], at: new Date(t) };
  });

  const items = pool.map((p) => ({ product: p._id, name: p.name, image: p.image, unit: p.unit, price: unitPrice(p), quantity: rand(1, 3) }));
  const subtotal = round2(items.reduce((s, it) => s + it.price * it.quantity, 0));
  const deliveryCharge = deliveryFor(subtotal);

  let paidAt;
  if (paymentStatus === 'paid') paidAt = paymentMethod === 'online' ? new Date(createdAt.getTime() + 5 * 60000) : new Date(t);

  await Order.create({
    orderNo: `DEMO${i + 1}-${rand(1000, 9999)}`,
    groupId: `DEMO${i + 1}`,
    customer: customer._id,
    store: store._id,
    items,
    subtotal,
    deliveryCharge,
    total: round2(subtotal + deliveryCharge),
    paymentMethod,
    paymentStatus,
    status,
    shipping: { name: customer.name, phone: customer.phone || '01712345678', address: 'House 12, Road 5, Dhanmondi, Dhaka', note: '' },
    paidAt,
    history,
    createdAt,
    updatedAt: new Date(t),
  });
  n += 1;
}

console.log(`Seeded ${n} demo orders`);
await mongoose.disconnect();
