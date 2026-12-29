import test from 'node:test';
import assert from 'node:assert/strict';
import { repair } from '../src/repair.ts';
import { example } from '../scripts/example.mjs';

test('rejects an incorrect edit and passes feedback into the next decision', () => {
  const pair = example(), prompts = [];
  const result = repair(pair, prompt => { prompts.push(prompt); return 1; }, () => {});
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /Rejected edit/);
  assert.equal(result.code, pair.original);
});
test('an invalid model response cannot edit files', () => {
  assert.throws(() => repair(example(), () => 99, () => {}), /No verified correction/);
});
test('abstains when the original test still passes', () => {
  const pair = example();
  assert.throws(() => repair({...pair, current: pair.original}, () => 1), /No source fix needed/);
});
test('refuses paths outside the scratch directory', () => {
  assert.throws(() => repair({...example(), source: '../bad.mjs'}, () => 1), /repository-relative/);
});
