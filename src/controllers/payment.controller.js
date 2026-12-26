import Cart from '../models/Cart.js';
import Order from '../models/Order.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { round2 } from '../utils/pricing.js';
import { cancelAndRestock } from '../services/orders.js';
import { validatePayment } from '../services/sslcommerz.js';

const clientUrl = (path) => `${process.env.CLIENT_URL}${path}`;
const withTran = (tran) => (tran ? `?tran=${encodeURIComponent(tran)}` : '');
const fail = (res, tran, reason) =>
  res.redirect(303, clientUrl(`/checkout/fail${withTran(tran)}${reason ? `${tran ? '&' : '?'}reason=${reason}` : ''}`));

// SSLCommerz sends the browser back with a POST (sometimes GET), so accept both
const readParams = (req) => ({ ...req.query, ...req.body });

export const sslSuccess = asyncHandler(async (req, res) => {
  const { tran_id: tranId, val_id: valId } = readParams(req);
  if (!tranId || !valId) return fail(res, tranId);

  const orders = await Order.find({ groupId: tranId, paymentMethod: 'online' });
  if (!orders.length) return fail(res, tranId);

  // already confirmed (page refresh or duplicate callback)
  if (orders.every((o) => o.paymentStatus === 'paid')) {
    return res.redirect(303, clientUrl(`/checkout/success${withTran(tranId)}`));
  }
  // the 30 minute hold ran out before payment arrived
  if (orders.every((o) => o.status === 'cancelled')) return fail(res, tranId, 'expired');

  let verdict;
  try {
    verdict = await validatePayment(valId);
  } catch {
    return fail(res, tranId, 'verify'); // keep the orders, the customer can contact support
  }

  const expected = round2(orders.reduce((s, o) => s + o.total, 0));
  const valid =
    ['VALID', 'VALIDATED'].includes(verdict?.status) &&
    verdict.tran_id === tranId &&
    Math.abs(Number(verdict.amount) - expected) < 1;

  if (!valid) {
    for (const o of orders) {
      await cancelAndRestock({ _id: o._id, paymentStatus: 'pending' }, { note: 'Payment could not be verified', payment: 'failed' });
    }
    return fail(res, tranId, 'invalid');
  }

  await Order.updateMany(
    { groupId: tranId, paymentStatus: 'pending', status: { $ne: 'cancelled' } },
    { $set: { paymentStatus: 'paid', paidAt: new Date(), valId }, $push: { history: { status: 'pending', note: 'Online payment received', at: new Date() } } }
  );

  const productIds = orders.flatMap((o) => o.items.map((i) => i.product));
  await Cart.updateOne({ user: orders[0].customer }, { $pull: { items: { product: { $in: productIds } } } });

  res.redirect(303, clientUrl(`/checkout/success${withTran(tranId)}`));
});

const failureHandler = (kind) =>
  asyncHandler(async (req, res) => {
    const { tran_id: tranId } = readParams(req);
    if (tranId) {
      const pending = await Order.find({ groupId: tranId, paymentMethod: 'online', paymentStatus: 'pending' }).select('_id');
      for (const o of pending) {
        await cancelAndRestock(
          { _id: o._id, paymentStatus: 'pending' },
          { note: kind === 'cancel' ? 'Payment cancelled by customer' : 'Payment failed', payment: kind === 'cancel' ? 'cancelled' : 'failed' }
        );
      }
    }
    res.redirect(303, clientUrl(`/checkout/${kind}${withTran(tranId)}`));
  });

export const sslFail = failureHandler('fail');
export const sslCancel = failureHandler('cancel');
