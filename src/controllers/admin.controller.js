import Order, { STATUSES } from '../models/Order.js';
import Store from '../models/Store.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const paging = (req, defLimit = 10) => ({
  page: Math.max(parseInt(req.query.page) || 1, 1),
  limit: Math.min(Math.max(parseInt(req.query.limit) || defLimit, 1), 50),
});
const pageInfo = (total, page, limit) => ({ total, page, pages: Math.max(Math.ceil(total / limit), 1) });

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit } = paging(req);
  const filter = {};
  if (['customer', 'manager', 'admin'].includes(req.query.role)) filter.role = req.query.role;
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: re }, { email: re }];
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit).select('name email role isActive authProvider photoURL createdAt').lean(),
    User.countDocuments(filter),
  ]);

  const managerIds = items.filter((u) => u.role === 'manager').map((u) => u._id);
  const stores = await Store.find({ manager: { $in: managerIds } }).select('name manager').lean();
  const storeOf = new Map(stores.map((s) => [String(s.manager), s.name]));
  res.json({ items: items.map((u) => ({ ...u, storeName: storeOf.get(String(u._id)) || '' })), ...pageInfo(total, page, limit) });
});

export const setUserActive = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  if (typeof isActive !== 'boolean') throw new ApiError(400, 'isActive must be true or false');
  if (String(req.params.id) === String(req.user._id)) throw new ApiError(400, 'You cannot deactivate your own account');

  const user = await User.findById(req.params.id).select('role');
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'admin') throw new ApiError(400, 'Admin accounts cannot be deactivated here');

  await User.updateOne({ _id: user._id }, { $set: { isActive } });
  res.json({ message: isActive ? 'User activated' : 'User deactivated' });
});

export const listStores = asyncHandler(async (req, res) => {
  const stores = await Store.aggregate([
    { $lookup: { from: 'users', localField: 'manager', foreignField: '_id', as: 'manager' } },
    { $unwind: '$manager' },
    { $lookup: { from: 'products', localField: '_id', foreignField: 'store', as: 'products', pipeline: [{ $project: { _id: 1 } }] } },
    { $addFields: { productCount: { $size: '$products' } } },
    { $project: { name: 1, logo: 1, address: 1, isActive: 1, createdAt: 1, productCount: 1, 'manager._id': 1, 'manager.name': 1, 'manager.email': 1 } },
    { $sort: { createdAt: -1 } },
  ]);
  res.json({ items: stores });
});

export const setStoreActive = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  if (typeof isActive !== 'boolean') throw new ApiError(400, 'isActive must be true or false');
  const store = await Store.findByIdAndUpdate(req.params.id, { $set: { isActive } }, { new: true });
  if (!store) throw new ApiError(404, 'Store not found');
  res.json({ message: isActive ? 'Store activated' : 'Store deactivated' });
});

export const listOrders = asyncHandler(async (req, res) => {
  const { page, limit } = paging(req);
  const filter = {};
  if (STATUSES.includes(req.query.status)) filter.status = req.query.status;
  const q = String(req.query.q || '').trim().slice(0, 40);
  if (q) filter.orderNo = new RegExp(escapeRegex(q), 'i');

  const [items, total] = await Promise.all([
    Order.find(filter).sort('-createdAt').skip((page - 1) * limit).limit(limit).populate('customer', 'name email').populate('store', 'name').lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ items, ...pageInfo(total, page, limit) });
});

export const listTransactions = asyncHandler(async (req, res) => {
  const { page, limit } = paging(req);
  const filter = { paymentStatus: 'paid' };
  if (['cod', 'online'].includes(req.query.method)) filter.paymentMethod = req.query.method;

  const [items, total, groups] = await Promise.all([
    Order.find(filter)
      .sort('-paidAt')
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('customer', 'name email')
      .populate('store', 'name')
      .select('orderNo total paymentMethod paidAt valId status groupId customer store')
      .lean(),
    Order.countDocuments(filter),
    Order.aggregate([{ $match: { paymentStatus: 'paid' } }, { $group: { _id: '$paymentMethod', total: { $sum: '$total' }, count: { $sum: 1 } } }]),
  ]);

  const pick = (m) => groups.find((g) => g._id === m) || { total: 0, count: 0 };
  res.json({
    items,
    summary: {
      total: groups.reduce((s, g) => s + g.total, 0),
      count: groups.reduce((s, g) => s + g.count, 0),
      online: { total: pick('online').total, count: pick('online').count },
      cod: { total: pick('cod').total, count: pick('cod').count },
    },
    ...pageInfo(total, page, limit),
  });
});
