import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, git, scan } from '../src/check.ts';

const base = "test('discount', () => expect(discount(500)).toBe(50))";
const rules = (after, before = base) => compare('cart.test.ts', before, after).map(f => f.rule);

test('deletion reports the original line and title', () => {
  const [f] = compare('cart.test.js', '\n' + base, '');
  assert.equal(f.rule, 'deleted');
  assert.equal(f.line, 2);
  assert.equal(f.test, 'discount');
});
test('new skips, todos, exclusive tests and disabled suites', () => {
  for (const skip of ['test.skip', 'it.skip', 'xit', 'test.todo']) {
    assert.deepEqual(rules(base.replace('test', skip)), ['disabled']);
  }
  assert.deepEqual(rules(base.replace('test', 'it.only')), ['focused']);
  assert.deepEqual(rules("describe.skip('cart', () => {" + base + '})', ''), ['disabled']);
  assert.deepEqual(rules("test('discount', {skip: true}, () => {})"), ['disabled']);
});
test('flags a weak matcher and lost assertions', () => {
  assert.deepEqual(rules(base.replace('toBe(50)', 'toBeDefined()')), ['weakened']);
  assert.deepEqual(rules("test('discount', () => {})"), ['weakened']);
  assert.deepEqual(rules("it('valid',()=>assert.ok(foo()))",
    "it('valid',()=>assert.strictEqual(foo(),42))"), ['weakened']);
});
test('flags a removed literal input', () => {
  assert.deepEqual(rules(base.replace('500', '600')), ['input-removed']);
});
test('points to the weakened assertion inside a multiline case', () => {
  const strong = [
    "test('minimum order', () => {",
    '  assert.equal(discount(499), 0);',
    '  assert.equal(discount(500), 50);',
    '});'
  ].join('\n');
  const weak = strong.replace('assert.equal(discount(500), 50)', 'assert.ok(discount(500) !== undefined)');
  const findings = compare('cart.test.mjs', strong, weak);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].rule, 'weakened');
  assert.equal(findings[0].line, 3);
});
test('handles nested duplicate titles per suite', () => {
  const first = "describe('morning', () => {" + base + '})';
  const second = "describe('night', () => {" + base + '})';
  const [finding] = compare('run.spec.ts', first + '\n' + second, second);
  assert.equal(finding.test, 'morning > discount');
});
test('ignores comments, strings, old skips, harmless formatting and equivalent matchers', () => {
  assert.deepEqual(rules('// test.skip("discount")\n' + base.replace('toBe', 'toEqual')), []);
  assert.deepEqual(rules("const label = 'test.only()';", ''), []);
  const skipped = base.replace('test', 'test.skip');
  assert.deepEqual(rules(skipped, skipped), []);
  assert.deepEqual(rules(base.replace('500', ' 500 ')), []);
});
test('broken syntax is a scan error', () => {
  assert.throws(() => rules("it('test', () => {"), /could not parse/);
});
test('real Git diff detects deletes and new skips, permits renames and unrelated edits', t => {
  const dir = mkdtempSync(join(tmpdir(), 'testsentinel-git-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const run = (...args) => git(args, dir);
  run('init', '-q');
  const file = join(dir, 'cart tests.spec.tsx');
  writeFileSync(file, base);
  run('add', '.');
  run('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'baseline');
  writeFileSync(join(dir, 'readme.md'), 'a change');
  assert.deepEqual(scan('HEAD', dir), []);
  const moved = join(dir, 'discount.spec.tsx');
  renameSync(file, moved);
  run('add', '-A');
  assert.deepEqual(scan('HEAD', dir), []);
  rmSync(moved);
  assert.equal(scan('HEAD', dir)[0].rule, 'deleted');
  writeFileSync(join(dir, 'new.test.mjs'), base.replace('test', 'it.skip'));
  assert.deepEqual(scan('HEAD', dir).map(f => f.rule).sort(), ['deleted', 'disabled']);
  assert.throws(() => scan('missing-base', dir));
});
