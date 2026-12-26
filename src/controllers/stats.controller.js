import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Store from '../models/Store.js';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const TZ = '+06:00'; // Bangladesh time
const TZ_MS = 6 * 60 * 60 * 1000;

const notCancelled = { status: { $ne: 'cancelled' } };
// a store/admin only counts orders that are cash on delivery or already paid online
const visible = { $or: [{ paymentMethod: 'cod' }, { paymentStatus: 'paid' }] };
const monthKey = { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } };
const lineTotal = { $multiply: ['$items.price', '$items.quantity'] };

// last N months, so months without orders still appear as zero
function monthWindow(n = 6) {
  const shifted = new Date(Date.now() + TZ_MS);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - i, 1));
    months.push({
      key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
    });
  }
  return { start: new Date(Date.UTC(y, m - (n - 1), 1) - TZ_MS), months };
}

const fillMonths = (months, rows) =>
  months.map((m) => {
    const r = rows.find((x) => x._id === m.key);
    return { label: m.label, sales: r?.sales || 0, orders: r?.orders || 0 };
  });

const monthlyStage = (start) => [
  { $match: { ...notCancelled, createdAt: { $gte: start } } },
  { $group: { _id: monthKey, sales: { $sum: '$total' }, orders: { $sum: 1 } } },
];

const byStatusStage = [{ $group: { _id: '$status', count: { $sum: 1 } } }];
const statusList = (rows) => rows.map((r) => ({ status: r._id, count: r.count }));
const countOf = (rows, status) => rows.find((r) => r.status === status)?.count || 0;

// order items -> product -> category, summed by category name
const categoryStages = [
  { $unwind: '$items' },
  { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } },
  { $unwind: '$p' },
  { $lookup: { from: 'categories', localField: 'p.category', foreignField: '_id', as: 'c' } },
  { $unwind: '$c' },
  { $group: { _id: '$c.name', sales: { $sum: lineTotal } } },
  { $sort: { sales: -1 } },
  { $limit: 5 },
  { $project: { _id: 0, name: '$_id', sales: 1 } },
];

export const customerStats = asyncHandler(async (req, res) => {
  const { start, months } = monthWindow();
  const mine = { customer: req.user._id };

  const [[f], topCategories, recent] = await Promise.all([
    Order.aggregate([
      { $match: mine },
      {
        $facet: {
          totals: [{ $match: notCancelled }, { $group: { _id: null, orders: { $sum: 1 }, spent: { $sum: '$total' } } }],
          byStatus: byStatusStage,
          monthly: monthlyStage(start),
        },
      },
    ]),
    Order.aggregate([{ $match: { ...mine, ...notCancelled } }, ...categoryStages]),
    Order.find(mine).sort('-createdAt').limit(4).populate('store', 'name').select('orderNo status total createdAt store').lean(),
  ]);

  const byStatus = statusList(f.byStatus);
  const active = ['pending', 'confirmed', 'processing', 'out_for_delivery'].reduce((s, k) => s + countOf(byStatus, k), 0);
  res.json({
    totals: { orders: f.totals[0]?.orders || 0, spent: f.totals[0]?.spent || 0, active, delivered: countOf(byStatus, 'delivered') },
    byStatus,
    monthly: fillMonths(months, f.monthly),
    topCategories,
    recent,
  });
});

export const managerStats = asyncHandler(async (req, res) => {
  const { start, months } = monthWindow();
  const base = { store: req.store._id, ...visible };

  const [[f], [p], lowStockItems] = await Promise.all([
    Order.aggregate([
      { $match: base },
      {
        $facet: {
          totals: [
            { $match: notCancelled },
            {
              $group: {
                _id: null,
                orders: { $sum: 1 },
                sales: { $sum: '$total' },
                revenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$total', 0] } },
              },
            },
          ],
          byStatus: byStatusStage,
          monthly: monthlyStage(start),
          topProducts: [
            { $match: notCancelled },
            { $unwind: '$items' },
            { $group: { _id: '$items.product', name: { $first: '$items.name' }, quantity: { $sum: '$items.quantity' }, sales: { $sum: lineTotal } } },
            { $sort: { quantity: -1 } },
            { $limit: 5 },
            { $project: { _id: 0, name: 1, quantity: 1, sales: 1 } },
          ],
        },
      },
    ]),
    Product.aggregate([
      { $match: { store: req.store._id } },
      {
        $group: {
          _id: null,
          products: { $sum: 1 },
          outOfStock: { $sum: { $cond: [{ $lte: ['$stock', 0] }, 1, 0] } },
          lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockAt'] }] }, 1, 0] } },
        },
      },
    ]),
    Product.find({ store: req.store._id, $expr: { $lte: ['$stock', '$lowStockAt'] } }).sort('stock').limit(5).select('name stock unit image').lean(),
  ]);

  const byStatus = statusList(f.byStatus);
  res.json({
    totals: {
      orders: f.totals[0]?.orders || 0,
      sales: f.totals[0]?.sales || 0,
      revenue: f.totals[0]?.revenue || 0,
      pending: countOf(byStatus, 'pending'),
      products: p?.products || 0,
      lowStock: p?.lowStock || 0,
      outOfStock: p?.outOfStock || 0,
    },
    byStatus,
    monthly: fillMonths(months, f.monthly),
    topProducts: f.topProducts,
    lowStockItems,
  });
});

export const adminStats = asyncHandler(async (req, res) => {
  const { start, months } = monthWindow();

  const [[f], userRows, storeRows, products, topStores, topCategories, recent] = await Promise.all([
    Order.aggregate([
      { $match: visible },
      {
        $facet: {
          totals: [
            { $match: notCancelled },
            {
              $group: {
                _id: null,
                orders: { $sum: 1 },
                sales: { $sum: '$total' },
                revenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$total', 0] } },
              },
            },
          ],
          byStatus: byStatusStage,
          monthly: monthlyStage(start),
        },
      },
    ]),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Store.aggregate([{ $group: { _id: '$isActive', count: { $sum: 1 } } }]),
    Product.countDocuments({}),
    Order.aggregate([
      { $match: { ...visible, ...notCancelled } },
      { $group: { _id: '$store', sales: { $sum: '$total' }, orders: { $sum: 1 } } },
      { $sort: { sales: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'stores', localField: '_id', foreignField: '_id', as: 's' } },
      { $unwind: '$s' },
      { $project: { _id: 0, name: '$s.name', sales: 1, orders: 1 } },
    ]),
    Order.aggregate([{ $match: { ...visible, ...notCancelled } }, ...categoryStages]),
    Order.find(visible).sort('-createdAt').limit(5).populate('customer', 'name').populate('store', 'name').select('orderNo status total createdAt customer store').lean(),
  ]);

  const role = (r) => userRows.find((x) => x._id === r)?.count || 0;
  res.json({
    totals: {
      customers: role('customer'),
      managers: role('manager'),
      stores: storeRows.reduce((s, r) => s + r.count, 0),
      activeStores: storeRows.find((r) => r._id === true)?.count || 0,
      products,
      orders: f.totals[0]?.orders || 0,
      sales: f.totals[0]?.sales || 0,
      revenue: f.totals[0]?.revenue || 0,
    },
    byStatus: statusList(f.byStatus),
    monthly: fillMonths(months, f.monthly),
    topStores,
    topCategories,
    recent,
  });
});
