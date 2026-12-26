import Order from '../models/Order.js';
import Product from '../models/Product.js';

// items: [{ product: id, quantity }]
export async function restockItems(items) {
  if (!items?.length) return;
  await Product.bulkWrite(
    items.map((i) => ({ updateOne: { filter: { _id: i.product }, update: { $inc: { stock: i.quantity } } } }))
  );
}

/**
 * Cancels an order exactly once and puts its stock back.
 * The status change is the lock: only the caller that really flips the order restocks.
 */
export async function cancelAndRestock(filter, { note = 'Order cancelled', payment } = {}) {
  const set = { status: 'cancelled' };
  if (payment) set.paymentStatus = payment;

  const order = await Order.findOneAndUpdate(
    { status: { $in: ['pending', 'confirmed', 'processing'] }, ...filter },
    { $set: set, $push: { history: { status: 'cancelled', note, at: new Date() } } },
    { new: true }
  );
  if (!order) return null;
  await restockItems(order.items);
  return order;
}

// Unpaid online orders hold stock for 30 minutes, then they are released
export async function expireStaleOrders() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  const stale = await Order.find({
    paymentMethod: 'online',
    paymentStatus: 'pending',
    status: 'pending',
    createdAt: { $lt: cutoff },
  }).select('_id');

  for (const o of stale) {
    await cancelAndRestock({ _id: o._id, paymentStatus: 'pending' }, { note: 'Payment not completed in time', payment: 'failed' });
  }
}
