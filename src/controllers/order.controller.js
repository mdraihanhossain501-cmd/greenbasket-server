import crypto from 'node:crypto';
import Cart from '../models/Cart.js';
import Order, { STATUSES } from '../models/Order.js';
import Product from '../models/Product.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { round2, unitPrice, deliveryFor } from '../utils/pricing.js';
import { cancelAndRestock, expireStaleOrders, restockItems } from '../services/orders.js';
import { initPayment, sslConfigured } from '../services/sslcommerz.js';

const PHONE = /^(?:\+?88)?01[3-9]\d{8}$/;

function cleanShipping(s = {}) {
  const name = String(s.name || '').trim();
  const phone = String(s.phone || '').replace(/[\s-]/g, '');
  const address = String(s.address || '').trim();
  const note = String(s.note || '').trim();
  if (name.length < 2) throw new ApiError(400, 'Please enter your full name');
  if (!PHONE.test(phone)) throw new ApiError(400, 'Please enter a valid Bangladeshi mobile number');
  if (address.length < 8) throw new ApiError(400, 'Please enter your full delivery address');
  return { name: name.slice(0, 60), phone, address: address.slice(0, 200), note: note.slice(0, 200) };
}

const makeGroupId = () => `GB${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

export const checkout = asyncHandler(async (req, res) => {
  const shipping = cleanShipping(req.body.shipping);
  const { paymentMethod } = req.body;
  if (!['cod', 'online'].includes(paymentMethod)) throw new ApiError(400, 'Please choose a payment method');
  if (paymentMethod === 'online' && !sslConfigured()) throw new ApiError(503, 'Online payment is not set up yet. Please choose cash on delivery');

  await expireStaleOrders();

  const cart = await Cart.findOne({ user: req.user._id }).populate({
    path: 'items.product',
    populate: { path: 'store', select: 'name isActive' },
  });
  const lines = (cart?.items || []).filter((i) => i.product && i.product.isActive && i.product.store?.isActive);
  if (!lines.length) throw new ApiError(400, 'Your cart is empty');

  // 1) reserve stock atomically, one product at a time; undo everything if any line fails
  const reserved = [];
  try {
    for (const l of lines) {
      const r = await Product.updateOne(
        { _id: l.product._id, isActive: true, stock: { $gte: l.quantity } },
        { $inc: { stock: -l.quantity } }
      );
      if (!r.modifiedCount) throw new ApiError(409, `"${l.product.name}" does not have enough stock. Please update your cart`);
      reserved.push({ product: l.product._id, quantity: l.quantity });
    }
  } catch (err) {
    await restockItems(reserved);
    throw err;
  }

  // 2) one order per store
  const byStore = new Map();
  for (const l of lines) {
    const sid = String(l.product.store._id);
    if (!byStore.has(sid)) byStore.set(sid, []);
    byStore.get(sid).push(l);
  }

  const groupId = makeGroupId();
  const docs = [...byStore.entries()].map(([storeId, storeLines], i) => {
    const items = storeLines.map((l) => ({
      product: l.product._id,
      name: l.product.name,
      image: l.product.image,
      unit: l.product.unit,
      price: unitPrice(l.product),
      quantity: l.quantity,
    }));
    const subtotal = round2(items.reduce((s, it) => s + it.price * it.quantity, 0));
    const deliveryCharge = deliveryFor(subtotal);
    return {
      orderNo: `${groupId}-${i + 1}`,
      groupId,
      customer: req.user._id,
      store: storeId,
      items,
      subtotal,
      deliveryCharge,
      total: round2(subtotal + deliveryCharge),
      paymentMethod,
      shipping,
      history: [{ status: 'pending', note: 'Order placed', at: new Date() }],
    };
  });

  let orders;
  try {
    orders = await Order.insertMany(docs);
  } catch (err) {
    await restockItems(reserved);
    throw err;
  }

  // 3) online: open a gateway session; cash on delivery: done
  if (paymentMethod === 'online') {
    try {
      const amount = round2(orders.reduce((s, o) => s + o.total, 0));
      const paymentUrl = await initPayment({ tranId: groupId, amount, user: req.user, shipping });
      return res.status(201).json({ groupId, paymentUrl });
    } catch (err) {
      await Order.deleteMany({ groupId });
      await restockItems(reserved);
      throw err;
    }
  }

  await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
  res.status(201).json({ groupId });
});

export const listMyOrders = asyncHandler(async (req, res) => {
  await expireStaleOrders();
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 6, 1), 30);
  const filter = { customer: req.user._id };
  if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

  const [items, total] = await Promise.all([
    Order.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit).populate('store', 'name logo').lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
});

export const getOrderGroup = asyncHandler(async (req, res) => {
  const orders = await Order.find({ groupId: req.params.tran, customer: req.user._id }).populate('store', 'name logo').lean();
  if (!orders.length) throw new ApiError(404, 'Order not found');
  res.json({ orders });
});

export const cancelMyOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id });
  if (!order) throw new ApiError(404, 'Order not found');
  if (order.status !== 'pending') throw new ApiError(400, 'Only orders the store has not confirmed yet can be cancelled');
  if (order.paymentMethod === 'online' && order.paymentStatus === 'paid') {
    throw new ApiError(400, 'Paid online orders cannot be cancelled here. Please contact support for a refund');
  }

  const cancelled = await cancelAndRestock({ _id: order._id, status: 'pending' }, { note: 'Cancelled by customer', payment: 'cancelled' });
  if (!cancelled) throw new ApiError(409, 'This order was just updated. Please refresh and try again');
  res.json({ order: cancelled });
});
