import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discount } from './cart.mjs';

test('orders of 500 or more get a discount of 50', () => {
  assert.equal(discount(0), 0);
  assert.equal(discount(499), 0);
  assert.equal(discount(500), 50);
  assert.equal(discount(501), 50);
});
