# TestSentinel AI

A Chainguard Check for pull requests that make JavaScript or TypeScript tests easier to pass. It compares test code with the base commit and reports lost coverage for review. The optional local repair tool can try a small set of boundary fixes against the original test.

## Try it locally

Use Node.js 24 or later, npm and Git. From the repository root, run

```sh
npm ci --ignore-scripts
npm test
npm run demo
```

The offline demo changes a discount condition from `amount >= 500` to `amount > 500` and replaces the assertion at 500 with a check that accepts any defined result. The scanner flags the weaker assertion. The demo restores the original test in a temporary directory, rejects one incorrect fix, then verifies the correct boundary. It uses a deterministic selector and makes no AI requests.

## Install the Check in another project

1. Connect a GitHub repository to [Chainguard Checks](https://www.chainguard.dev/docs/chainguard/checks/getting-started) with `chainctl develop init`.
2. Copy [`.chainguard/ci.yaml`](.chainguard/ci.yaml) into the same location in that repository. If a single-file `ci.yaml` already exists, keep it and save this workflow beside it as `testsentinel.yaml`. For the directory layout, see the [configuration reference](https://www.chainguard.dev/docs/chainguard/checks/configuration).
3. Run `chainctl checks validate .` and open a pull request. Review **Chainguard Checks (presubmit)** on GitHub.

The standalone YAML includes the scanner, its package manifest, and a lockfile. The job uses Git, Node.js 24, and npm. Its only network destination is `registry.npmjs.org` to install the pinned TypeScript parser. It reads test files as syntax trees and does not execute application code or invoke a model.

## What the scanner reports

| Finding | Example | Suggested response |
| --- | --- | --- |
| `deleted` | A named test disappears | Check for an intentional rename or restore the test. |
| `disabled` | `it.skip`, `test.todo`, or a skipped suite | Re-enable the case and investigate the failure. |
| `focused` | `describe.only` | Remove the focus flag so other tests run. |
| `weakened` | `toBe(50)` becomes `toBeDefined()` | Reinstate a meaningful assertion. |
| `input-removed` | `discount(500)` becomes `discount(600)` | Review the lost input and retain the boundary case. |

The scanner recognizes literal titles in common Jest, Vitest and Node test patterns. It examines changed `.test.*`, `.spec.*` and test-directory files with JavaScript or TypeScript extensions. It matches cases by file and nested title. Title changes, refactors, and intentionally removed cases can require review. Dynamic test names, custom matchers, and equivalent-looking changes in expected values can escape detection. A passing result only covers the supported patterns.

## Local commands

| Command | Purpose |
| --- | --- |
| `npm run check` | Compare the working tree and untracked test files with HEAD. |
| `npm run check -- --base origin/main --json` | Compare against a specific base and print structured findings. |
| `npm run typecheck` | Check the TypeScript sources. |
| `npm run build` | Regenerate the portable YAML after changing `src/check.ts` or dependencies. |
| `node scripts/build.mjs --verify` | Check that the generated file is current. |

In CI, the base comes from `CHAINGUARD_BASE_REVISION`. Exit codes are `0` for no findings, `1` for findings, and `2` for a scan error. A missing CI base is an error. No relevant files is a quiet pass.

## Optional Codex repair

The first version supports one trusted, dependency-free `.mjs` module and one `node:test` file that imports it. Confirm that the original test still reflects the product requirement. Use a local branch containing a regression and a weakened test, with the correct versions available on the base branch. For example, after making the discount changes above in a working copy, run

```sh
npm run repair -- --codex --base HEAD --source examples/cart.mjs --test examples/cart.test.mjs
```

This opt-in command requires an authenticated Codex CLI. It sends the selected source, original test and test feedback to Codex and may use your model allowance. Use only files you trust and are allowed to share. It executes the selected files locally in temporary directories. Node permissions are limited, but this is not a sandbox for hostile code.

The original test must pass on the base and fail with an assertion on the changed implementation. Codex selects a comparison change from a fixed list, such as `>` to `>=`. Each candidate runs against the restored test. The tool stops after three attempts, when the model abstains, or when no candidates remain. A successful proposal goes into a temporary directory for review. Merge it carefully with any new tests, run the full suite and push the reviewed changes to the same PR. The tool never pushes or changes the Check.

See [setup.md](setup.md) for registration, the event rules and the submission checklist.
