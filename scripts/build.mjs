import { readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

// The validator accepts YAML in .chainguard/, but rejects adjacent source files.
// Package the scanner and its locked runtime dependency in a single workflow.
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const compiler = lock.packages['node_modules/typescript'];
const pkg = { name: 'testsentinel-runtime', private: true, dependencies: { typescript: compiler.version } };
const runtime = { name: pkg.name, lockfileVersion: 3, packages: {
  '': pkg, 'node_modules/typescript': compiler
} };
const code = ts.transpileModule(readFileSync('src/check.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext,
    newLine: ts.NewLineKind.LineFeed }
}).outputText.trim();
const script = [
  'set -eu',
  'dir=$(mktemp -d)',
  'cat > "$dir/package.json" <<\'PACKAGE\'',
  JSON.stringify(pkg), 'PACKAGE',
  'cat > "$dir/package-lock.json" <<\'LOCK\'',
  JSON.stringify(runtime, null, 2), 'LOCK',
  '(cd "$dir" && npm ci --ignore-scripts --no-audit --no-fund --loglevel=error)',
  'cat > "$dir/check.mjs" <<\'SCANNER\'',
  code, 'SCANNER',
  'node "$dir/check.mjs" --ci'
].join('\n');
const yaml = [
  '# Generated from src/check.ts by npm run build. Copy this file to .chainguard/ci.yaml.',
  'version: 1',
  'environment:',
  '  packages: [git, nodejs-24, npm]',
  'checks:',
  '  testsentinel:',
  '    description: Detect deleted, disabled and weakened JavaScript and TypeScript tests',
  '    network:',
  '      egress: [registry.npmjs.org]',
  '    script: |',
  ...script.split('\n').map(line => line ? '      ' + line : ''),
  ''
].join('\n');
const output = '.chainguard/ci.yaml';
if (process.argv.includes('--verify')) {
  if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== yaml) {
    throw new Error('Workflow is stale. Run npm run build.');
  }
} else {
  writeFileSync(output, yaml);
}
