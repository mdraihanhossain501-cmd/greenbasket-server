import Order, { STATUSES, STORE_FLOW } from '../models/Order.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cancelAndRestock, expireStaleOrders } from '../services/orders.js';

// a store only sees orders that are cash on delivery, or already paid online
const visible = (storeId) => ({ store: storeId, $or: [{ paymentMethod: 'cod' }, { paymentStatus: 'paid' }] });

export const listStoreOrders = asyncHandler(async (req, res) => {
  await expireStaleOrders();
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 8, 1), 30);
  const filter = visible(req.store._id);
  if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

  const [items, total] = await Promise.all([
    Order.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit).populate('customer', 'name email phone').lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const order = await Order.findOne({ _id: req.params.id, ...visible(req.store._id) });
  if (!order) throw new ApiError(404, 'Order not found');
  if (!STORE_FLOW[order.status]?.includes(status)) {
    throw new ApiError(400, `An order that is ${order.status.replace(/_/g, ' ')} cannot be changed to ${String(status).replace(/_/g, ' ')}`);
  }

  if (status === 'cancelled') {
    const cancelled = await cancelAndRestock(
      { _id: order._id, status: order.status },
      { note: 'Cancelled by the store', payment: order.paymentMethod === 'cod' ? 'cancelled' : undefined }
    );
    if (!cancelled) throw new ApiError(409, 'This order was just updated. Please refresh and try again');
    return res.json({ order: cancelled });
  }

  const set = { status };
  if (status === 'delivered' && order.paymentMethod === 'cod') {
    set.paymentStatus = 'paid'; // cash collected on delivery
    set.paidAt = new Date();
  }
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    { $set: set, $push: { history: { status, note: 'Updated by the store', at: new Date() } } },
    { new: true }
  );
  if (!updated) throw new ApiError(409, 'This order was just updated. Please refresh and try again');
  res.json({ order: updated });
});
