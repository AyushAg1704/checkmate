import { compare } from '../src/check.ts';
import { repair } from '../src/repair.ts';
import { example } from './example.mjs';

const pair = example();
console.log('Offline demo with a deterministic edit selector. No model request.');
for (const f of compare(pair.test, pair.restored, pair.edited)) {
  console.log(f.path + ':' + f.line + ' [' + f.rule + '] ' + f.message);
}
const fix = repair(pair, () => 1);
if (fix.code !== pair.original) throw new Error('Demo did not restore the intended boundary.');
console.log('Verified the original test against the repaired code. No files changed.');
