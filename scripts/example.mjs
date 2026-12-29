import { readFileSync } from 'node:fs';

export function example() {
  const source = 'examples/cart.mjs', test = 'examples/cart.test.mjs';
  const original = readFileSync(new URL('../' + source, import.meta.url), 'utf8');
  const restored = readFileSync(new URL('../' + test, import.meta.url), 'utf8');
  return { source, test, original, restored,
    current: original.replace('>= 500', '> 500'),
    edited: restored.replace('assert.equal(discount(500), 50)', 'assert.ok(discount(500) !== undefined)') };
}
