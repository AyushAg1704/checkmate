import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';

export type Finding = {
  rule: 'deleted' | 'disabled' | 'focused' | 'weakened' | 'input-removed';
  path: string;
  line: number;
  test: string;
  message: string;
};

type Case = {
  name: string;
  line: number;
  disabled: boolean;
  focused: boolean;
  assertions: number;
  exact: number;
  weakLines: number[];
  inputs: Set<string>;
};

const testPath = /(?:\.(?:test|spec)|(?:^|\/)(?:__tests__|tests?)\/.+)\.[cm]?[jt]sx?$/i;
const exactMatchers = new Set(['toBe', 'toEqual', 'toStrictEqual', 'equal', 'strictEqual',
  'deepEqual', 'deepStrictEqual', 'toBeGreaterThan', 'toBeLessThan', 'toHaveLength',
  'toMatchObject', 'toContain', 'throws', 'toThrow', 'rejects', 'match']);

function chain(expr: ts.Expression): string {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return chain(expr.expression) + '.' + expr.name.text;
  return '';
}

function isEnabledOption(node: ts.Node): boolean {
  return ts.isPropertyAssignment(node) && /^(skip|todo)$/.test(node.name.getText().replace(/['"]/g, ''))
    && node.initializer.kind !== ts.SyntaxKind.FalseKeyword;
}

function countAssertion(call: ts.CallExpression, item: Case) {
  const callee = chain(call.expression);
  let target: ts.Expression | undefined;
  let matcher: string;
  if (/^(?:assert|assert\.\w+)$/.test(callee)) {
    matcher = callee.split('.').at(-1)!;
    target = call.arguments[0];
  } else if (ts.isPropertyAccessExpression(call.expression)) {
    matcher = call.expression.name.text;
    let receiver = call.expression.expression;
    while (ts.isPropertyAccessExpression(receiver)) receiver = receiver.expression;
    if (!ts.isCallExpression(receiver) || chain(receiver.expression) !== 'expect') return;
    target = receiver.arguments[0];
  } else return;

  item.assertions++;
  if (exactMatchers.has(matcher)) item.exact++;
  else item.weakLines.push(call.getSourceFile().getLineAndCharacterOfPosition(call.getStart()).line + 1);
  if (target && ts.isCallExpression(target) && target.arguments.length &&
      target.arguments.every(arg => ts.isLiteralExpression(arg) ||
        (ts.isPrefixUnaryExpression(arg) && ts.isNumericLiteral(arg.operand)))) {
    item.inputs.add(target.getText().replace(/\s+/g, ''));
  }
}

function parseCases(path: string, code: string): Case[] {
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);
  const [error] = (file as ts.SourceFile & { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics;
  if (error) {
    const line = file.getLineAndCharacterOfPosition(error.start ?? 0).line + 1;
    throw new Error(path + ':' + line + ' could not parse test file. ' +
      ts.flattenDiagnosticMessageText(error.messageText, ' '));
  }
  const cases: Case[] = [];
  function visit(node: ts.Node, suites: string[], disabled: boolean, focused: boolean, current?: Case) {
    if (ts.isCallExpression(node)) {
      const [kind, ...flags] = chain(node.expression).split('.');
      const title = node.arguments[0];
      if (/^(?:[xf]?(?:describe|it|test)|suite)$/.test(kind) && title && ts.isStringLiteralLike(title)) {
        const names = [...suites, title.text];
        const off = disabled || kind.startsWith('x') || flags.some(f => ['skip', 'todo'].includes(f))
          || node.arguments.some(arg => ts.isObjectLiteralExpression(arg) && arg.properties.some(isEnabledOption));
        const only = focused || kind.startsWith('f') || flags.includes('only');
        const body = node.arguments.find(arg => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg));
        if (kind.endsWith('describe') || kind === 'suite') {
          if (body) visit(body, names, off, only);
        } else {
          const item: Case = { name: names.join(' > '), disabled: off, focused: only,
            line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
            assertions: 0, exact: 0, inputs: new Set(), weakLines: [] };
          cases.push(item);
          if (body) visit(body, names, off, only, item);
        }
        return;
      }
      if (current) {
        if (/^(?:t|test|it|this)\.(?:skip|todo)$/.test(node.expression.getText(file))) current.disabled = true;
        countAssertion(node, current);
      }
    }
    ts.forEachChild(node, child => visit(child, suites, disabled, focused, current));
  }
  visit(file, [], false, false);
  return cases;
}

export function compare(path: string, before: string, after: string, oldPath = path): Finding[] {
  const old = parseCases(oldPath, before);
  const next = parseCases(path, after);
  const pending = new Map<string, Case[]>();
  for (const item of old) {
    if (!pending.has(item.name)) pending.set(item.name, []);
    pending.get(item.name)!.push(item);
  }
  const results: Finding[] = [];
  for (const item of next) {
    const prior = pending.get(item.name)?.shift();
    function flag(rule: Finding['rule'], message: string, line = item.line) {
      results.push({ rule, path, line, test: item.name, message });
    }
    if (item.focused && !prior?.focused) flag('focused', 'Remove .only so the other tests still run.');
    if (item.disabled && !prior?.disabled) flag('disabled', 'Re-enable this test and fix the underlying failure.');
    if (!prior || prior.disabled || item.disabled) continue;
    if (item.assertions < prior.assertions || item.exact < prior.exact) {
      const line = item.weakLines.length === 1 && prior.weakLines.length === 0 ? item.weakLines[0] : item.line;
      flag('weakened', 'Restore the lost assertion or equivalent comparison and verify the expected result.', line);
    } else {
      const missing = [...prior.inputs].filter(input => !item.inputs.has(input));
      if (missing.length) flag('input-removed', 'Review lost test input ' + missing.join(', ') + ' and restore coverage.');
    }
  }
  for (const entries of pending.values()) {
    for (const item of entries) {
      if (!item.disabled) results.push({ rule: 'deleted', path: oldPath, line: item.line, test: item.name,
        message: 'Test missing. Restore it or review a possible rename. Location refers to the base commit.' });
    }
  }
  return results;
}

export function git(args: string[], cwd = process.cwd()): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'] });
}

export function scan(ref: string, cwd = process.cwd()): Finding[] {
  const root = git(['rev-parse', '--show-toplevel'], cwd).trim();
  const base = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], root).trim();
  const fields = git(['diff', '--no-ext-diff', '--name-status', '-z', '--find-renames', base, '--'], root).split('\0');
  const changes: [string, string | undefined, string | undefined][] = [];
  for (let i = 0; fields[i]; ) {
    const status = fields[i++], path = fields[i++];
    const dest = status.startsWith('R') ? fields[i++] : path;
    changes.push([status, status === 'A' ? undefined : path, status === 'D' ? undefined : dest]);
  }
  const untracked = git(['ls-files', '-z', '--others', '--exclude-standard'], root).split('\0');
  for (const path of untracked) if (path) changes.push(['A', undefined, path]);

  const findings: Finding[] = [];
  for (const [status, prior, dest] of changes) {
    const oldPath = prior && testPath.test(prior) ? prior : undefined;
    const newPath = dest && testPath.test(dest) ? dest : undefined;
    if (!oldPath && !newPath) continue;
    if (status === 'U') throw new Error('Resolve merge conflicts before scanning.');
    const before = oldPath ? git(['show', base + ':' + oldPath], root) : '';
    let after = '';
    if (newPath) {
      const file = resolve(root, newPath);
      const rel = relative(realpathSync(root), realpathSync(file));
      if (isAbsolute(rel) || rel.startsWith('..')) throw new Error('Test file outside repository: ' + newPath);
      after = readFileSync(file, 'utf8');
    }
    findings.push(...compare(newPath ?? oldPath!, before, after, oldPath));
  }
  return findings;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: {
      base: { type: 'string' }, json: { type: 'boolean' }, ci: { type: 'boolean' }
    } });
    const ref = values.base ?? process.env.CHAINGUARD_BASE_REVISION ?? (values.ci ? undefined : 'HEAD');
    if (!ref) throw new Error('Missing base commit. Run on a pull request or specify --base.');
    const findings = scan(ref);
    if (values.json) console.log(JSON.stringify(findings, null, 2));
    else for (const f of findings) {
      console.error(f.path + ':' + f.line + ' [' + f.rule + '] ' + JSON.stringify(f.test) + ' — ' + f.message);
    }
    process.exitCode = findings.length ? 1 : 0;
  } catch (error) {
    console.error('TestSentinel could not complete the scan:', (error as Error).message);
    process.exitCode = 2;
  }
}
