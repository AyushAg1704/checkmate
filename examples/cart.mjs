export function discount(amount) {
  if (amount < 0) throw new RangeError('Invalid order value');
  return amount >= 500 ? 50 : 0;
}
