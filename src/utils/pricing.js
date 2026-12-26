const num = (v, d) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

export const round2 = (n) => Math.round(n * 100) / 100;

export const unitPrice = (p) => (p.discountPrice > 0 && p.discountPrice < p.price ? p.discountPrice : p.price);

export const deliveryConfig = () => ({
  charge: num(process.env.DELIVERY_CHARGE, 60),
  freeAbove: num(process.env.FREE_DELIVERY_ABOVE, 1000),
});

export const deliveryFor = (subtotal) => {
  const { charge, freeAbove } = deliveryConfig();
  return subtotal >= freeAbove ? 0 : charge;
};
