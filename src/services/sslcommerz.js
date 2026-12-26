import ApiError from '../utils/ApiError.js';

const host = () => (process.env.SSLC_LIVE === 'true' ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com');

export const sslConfigured = () =>
  Boolean(process.env.SSLC_STORE_ID && process.env.SSLC_STORE_PASSWORD && process.env.API_PUBLIC_URL);

export async function initPayment({ tranId, amount, user, shipping }) {
  const base = process.env.API_PUBLIC_URL.replace(/\/$/, '');
  const body = new URLSearchParams({
    store_id: process.env.SSLC_STORE_ID,
    store_passwd: process.env.SSLC_STORE_PASSWORD,
    total_amount: amount.toFixed(2),
    currency: 'BDT',
    tran_id: tranId,
    success_url: `${base}/api/payments/ssl/success`,
    fail_url: `${base}/api/payments/ssl/fail`,
    cancel_url: `${base}/api/payments/ssl/cancel`,
    cus_name: shipping.name,
    cus_email: user.email,
    cus_add1: shipping.address,
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    cus_phone: shipping.phone,
    shipping_method: 'NO',
    product_name: 'GreenBasket grocery order',
    product_category: 'Grocery',
    product_profile: 'general',
  });

  let json;
  try {
    const res = await fetch(`${host()}/gwprocess/v4/api.php`, { method: 'POST', body, signal: AbortSignal.timeout(20000) });
    json = await res.json();
  } catch {
    throw new ApiError(502, 'Could not reach the payment gateway. Please try again or choose cash on delivery');
  }

  if (json?.status !== 'SUCCESS' || !json.GatewayPageURL) {
    console.error('SSLCommerz init failed:', json?.failedreason || json);
    throw new ApiError(502, 'The payment gateway could not start the payment. Please try again or choose cash on delivery');
  }
  return json.GatewayPageURL;
}

export async function validatePayment(valId) {
  const qs = new URLSearchParams({
    val_id: valId,
    store_id: process.env.SSLC_STORE_ID,
    store_passwd: process.env.SSLC_STORE_PASSWORD,
    format: 'json',
  });
  const res = await fetch(`${host()}/validator/api/validationserverAPI.php?${qs}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Payment validation request failed');
  return res.json();
}
