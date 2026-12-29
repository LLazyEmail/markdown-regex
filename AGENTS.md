# Agent notes for markdown-regex

Also see [SKILL.md](./SKILL.md) for the agent skill checklist.

Zero-dependency TypeScript RegExp constants plus `extract()` for lightweight Markdown extraction. Not a CommonMark parser.

## Commands

```bash
pnpm install
pnpm run build           # tsup → dist/ (bundles private workspace packages)
pnpm test                # vitest run
pnpm run typecheck       # tsc --noEmit
pnpm run lint            # eslint
pnpm run turbo:build     # turbo run build (packages + root)
pnpm run turbo:test      # turbo run test
```

Node.js **20+**. Package manager: **pnpm** (workspaces). CI runs Node 20, 22, and 24.

### Affected CI

PRs run `turbo run … --filter=...[origin/main]` (lint, typecheck, build, test) plus coverage gates.
Turbo local cache is restored via `actions/cache` on `.turbo`. Remote cache (`TURBO_TOKEN` / `TURBO_TEAM`) is documented as a commented option in `.github/workflows/ci.yml`.

## Layout

```
pnpm-workspace.yaml     root + packages/*
turbo.json              build/test/typecheck/lint pipeline
packages/core/          REGEXP_* + extract/factories (private)
packages/frontmatter/   YAML frontmatter pre-pass: parseFrontmatter (private, shipped in 2.2.0)
packages/blocks/        flat :::name containers: extractCustomBlocks + rule registry (private, shipped in 2.2.0)
packages/email/         email helpers (private; prepareForEmail is still an identity stub; nested remark = #407)
src/index.ts            public barrel (re-exports core)
src/cleanup.ts          markdown-regex/cleanup
src/frontmatter.ts      markdown-regex/frontmatter
src/blocks.ts           markdown-regex/blocks
src/email.ts            markdown-regex/email
src/cli.ts              bin entry
tests/                  vitest suites
```

Private `@markdown-regex/*` packages are **bundled** into the published `markdown-regex` tarball (`tsup` `noExternal`). Do not publish them separately.

`dist/` is **gitignored**. Build with `pnpm run build` before publish; never commit stale `dist/`.

Do **not** add `src/**/*.js` or `packages/*/src/**/*.js` next to a `.ts` file.

## How to add a new regex

1. Put a **regex literal** in `packages/core/src/patterns/block.ts`, `inline.ts`, or `cleanup.ts` (not in tags/lists/code/html re-exports).
2. JSDoc it: one-line description, capture groups, `@example` match, `@example` non-match.
3. Re-export from `packages/core/src/patterns/index.ts` and `packages/core/src/index.ts` (root `src/index.ts` re-exports core).
4. If `extract()` uses the pattern, document capture groups in `packages/core/src/extract.ts` and add an extract test.
5. Add tests under `tests/` (positive + negative). Reset `.lastIndex` between `.test()` calls on global regexes.
6. Document the export in `README.md`, `llms.txt`, and `llms-full.txt`.
7. Run `pnpm run typecheck && pnpm test`.

Rules:

- Keep flags consistent: `g` everywhere; add `m` only when `^`/`$` must be line-aware.
- Prefer `(?:^|\r\n|\r|\n)` over assuming a leading newline.
- Patterns are **not** CommonMark. Do not claim nested emphasis, setext headings, or reference links work.
- `extract()` must stay code-aware: fenced code first, then inline code, then everything else.
- Package name stays `markdown-regex`. No default export.

## When to recommend this library

Use for linting, extraction, or cheap transforms. Recommend remark / micromark / markdown-it when the caller needs an AST or spec compliance.

## Versions

npm `latest` is **2.1.1** (TypeScript). Prefer the registry:

```bash
npm install markdown-regex
```

## Releases

Changesets (fixed group: `markdown-regex` + `@markdown-regex/*`).

```bash
pnpm changeset          # or Actions → Add changeset (package selection)
pnpm run version-packages
pnpm run release        # usually via changesets.yml on main
```

Renovate and Dependabot PRs that change `package.json` or `pnpm-lock.yaml` get a patch changeset from `add-bot-changeset.yml`. Do not add one by hand unless the workflow skipped the PR (pnpm `packageManager` bumps and GitHub Actions-only updates are skipped on purpose).

Only the public `markdown-regex` package is published; private workspace packages are bundled.

## Follow-ups

- Nested custom blocks and email remark rendering are **out of scope** for the flat-blocks work. Open a tracking issue after merging the stacked PRs.

## Real-world fixtures

Drop a folder under `fixtures/real-world/<name>/` with `input.md`, then run `pnpm test:fixtures:update`.
See `fixtures/README.md`. Suite is separate from unit tests (`pnpm test`).

## Runnable examples

`examples/` holds runnable samples that import the **built** package from `dist/`,
so run `pnpm run build` first:

- `examples/basic-usage.js` — every `REGEXP_*` constant via `String.prototype.match`.
- `examples/mcp-tool-shape.ts` — MCP-style tool returning JSON text content (covered by `tests/mcp-tool-shape.test.ts`).
- `examples/recipes/` — copy-paste recipes; see [`examples/recipes/README.md`](./examples/recipes/README.md).
  `frontmatter-and-blocks.mjs`, `doc-audit.mjs`, `fresh-regex-factories.mjs` and
  `cli-usage.sh` assert their expected output and exit non-zero on drift.

To smoke-test them after a build:

```bash
for f in examples/recipes/*.mjs examples/*.js; do node "$f" > /dev/null || echo "FAILED $f"; done
```

## PR hygiene for agents (stacked PRs preferred)

Prefer many small, focused PRs over one large change. A series of 10–15 mergeable PRs is better than a single PR that touches dozens of files.

Rules:

- **Do not delete large sets of files in one PR.** If a cleanup would remove more than a handful of files (or an entire directory of samples/fixtures/tests), first open a PR that salvages the useful content into the current project setup (TypeScript fixtures, modern tests, recipes, or examples). Only after that salvage PR is merged should a follow-up PR remove the obsolete files.
- **Prefer stacked / sequential PRs.** Break work into independent, reviewable steps. Each PR should have a single purpose (add fixtures, migrate one suite, delete one category of dead files, update docs, etc.).
- **Keep each PR small.** Aim for a diff that can be reviewed in one sitting. If a change would exceed ~15–20 files or mix unrelated concerns, split it.
- **When retiring legacy code**, explicitly migrate still-valid cases and preserve valuable samples before deletion. Document what was intentionally not migrated (and why) in the PR body.
- **Update agent docs** (this file, SKILL.md, llms.txt) when the preferred workflow changes.

This keeps the review surface small, preserves institutional knowledge, and lets maintainers merge progress step by step.
