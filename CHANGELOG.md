# Changelog

## 2.2.18

### Patch Changes

- 2aef282: chore(deps): bump minimatch from 11.0.10 to 11.0.31 (#504)
- 71e0a45: chore(deps): update dependency turbo to v2.11.19 (#507)

## 2.2.17

### Patch Changes

- 5b03f69: chore(deps): update dependency turbo to v2.11.18 (#499)

## 2.2.16

### Patch Changes

- ce26995: fix(deps): update Vite from 8.3.5 to 8.4.6 to resolve Dependabot alert #277

## 2.2.15

### Patch Changes

- 4652761: chore(deps): update dependency @types/node to v26.6.12 (#471)
- 70c9206: chore(deps): update dependency eslint to v10.17.0 (#473)
- 388be3c: chore(deps): update dependency typescript-eslint to v8.77.0 (#482)
- d9175e8: chore(deps): update dependency globals to v17.15.1 (#487)

## 2.2.14

### Patch Changes

- 2b92076: chore(deps): update dependency prettier to v3.10.3 (#475)

## 2.2.13

### Patch Changes

- a49b40e: Fix fenced code blocks not being detected when the closing fence is followed by a CRLF (Windows) line ending.
- bea58f5: chore(deps): update dependency @changesets/cli to v3.2.0 (#474)
- 060fbc4: chore(deps): update dependency turbo to v2.11.17 (#476)

## 2.2.12

### Patch Changes

- b076cca: chore(deps): update dependency typescript-eslint to v8.75.0 (#465)

## 2.2.11

### Patch Changes

- 7c3c5c1: chore(deps): update dependency globals to v17.15.0 (#456)

## 2.2.10

### Patch Changes

- ec7fc75: chore(deps): bump cross-spawn from 7.0.6 to 7.1.2 (#459)

## 2.2.9

### Patch Changes

- 76bfa2b: chore(deps): update dependency glob to v15.0.2 (#464)

## 2.2.8

### Patch Changes

- f942e75: chore(deps): update dependency glob to v15 (#454)

## 2.2.7

### Patch Changes

- 795fa1d: chore(deps): update dependency @changesets/cli to v3.1.0 (#449)

## 2.2.6

### Patch Changes

- 3279e3f: chore(deps): update dependency prettier to v3.10.2 (#457)

## 2.2.5

### Patch Changes

- 0eee228: chore(deps): update dependency @types/node to v26.6.11 (#442)

## 2.2.4

### Patch Changes

- c9d12d6: chore(deps): update dependency eslint to v10.16.0 (#450)

## 2.2.3

### Patch Changes

- d53b34f: chore(deps): update dependency eslint to v10.15.0 (#427)
- 2c49ad6: chore(deps): update vitest monorepo to v5.1.2 (#443)

## 2.2.2

### Patch Changes

- 92d7404: Include dependency updates merged after 2.2.1 that had no changeset: glob 14.0.6 (#423), vitest 5.1.1 (#435), turbo 2.11.13 (#426), and prettier 3.10.1 (#425).
- c5a9ecf: chore(deps): update dependency typescript-eslint to v8.74.0 (#424)

## 2.2.1

### Patch Changes

- 3253e19: Document the 2.2.0 subpaths (`markdown-regex/frontmatter`, `/blocks`, `/email`, `/cleanup`) and the CLI in the agent docs that ship in the tarball (`llms.txt`, `llms-full.txt`, `SKILL.md`, `AGENTS.md`), and add a test that keeps them in sync with the runtime exports.
- 761c1ff: Fix `extract()` false positives: stripped code no longer shows up in `bold` (the `__CODE_BLOCK__` / `__INLINE_CODE__` placeholders matched the `__text__` branch of `REGEXP_STRONG`), and `**bold**` is no longer also reported as italic `*bold*`. Italic nested inside bold (`**a *b* c**`) is now found.

## 2.2.0

### Minor Changes

- e0de542: Add flat `:::name` custom blocks on `markdown-regex/blocks` with fence-first extraction, a small rule registry for ordering, tests, and docs. Nested/email remark rendering is deferred.
- 5cbf40d: Add a zero-dependency YAML frontmatter pre-pass on `markdown-regex/frontmatter` (`parseFrontmatter`), with tests and docs.
- 4a19385: Adopt pnpm workspaces + Turborepo. Split private `@markdown-regex/{core,frontmatter,blocks,email}` packages (bundled into the public package) and add subpath exports `./frontmatter`, `./blocks`, and `./email` alongside `./cleanup`.

### Patch Changes

- 9f1b6cd: Scaffold changesets for changelog fragments and a future auto-version flow (no publish in this change).
- 3ad3775: Port Changesets release tooling from generate-template: `@changesets/cli`, Add changeset workflow with package selection, Version packages / publish workflow, and a fixed versioning group for `markdown-regex` + `@markdown-regex/*`.
- c1aaaa0: Extend CI with affected-only turbo filters (`--filter=...[origin/main]`), lint + typecheck, per-package coverage gates, Node 20/22/24 matrix, and turbo local/Actions caching (remote cache left as a commented option).
- e1d646c: Add a real-world fixture Vitest suite (`pnpm test:fixtures`) with automatic folder discovery under `fixtures/real-world/`, file snapshots for extract/frontmatter/blocks, and a separate Fixtures CI job (PR + nightly).
- 091df36: Consolidate all REGEXP_* literals into `src/patterns/` (tags/lists/code/html become re-exports), align `extract()` capture groups with italic/inline-code docs, and document that `dist/` stays gitignored.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Renamed `REGEXP_EM` → `REGEXP_ITALIC` (breaking)
- Tests collapsed to a small TypeScript suite against `src/` via ts-jest

### Removed

- Legacy dual JS sources scheduled for deletion (see hygiene PR)
- Sprawl of per-tag test folders replaced by `tests/*.test.ts`

## [2.0.0-beta.1] - 2026-09-11

### Changed (Breaking)

- Migrated source to TypeScript
- Replaced Rollup with tsup
- Removed `os` dependency; newlines are platform-agnostic
- Modern `package.json` exports map

### Added

- tsup build (CJS + ESM + IIFE + dts)
- TypeScript strict config

## [1.2.0] - 2024-03-18

### Added

- Tests, types, CONTRIBUTING, CHANGELOG, examples, CI

## [1.1.0] - 2023-02-10

### Added

- Initial regex patterns and Rollup build

[Unreleased]: https://github.com/LLazyEmail/markdown-regex/compare/v2.0.0-beta.1...HEAD
[2.0.0-beta.1]: https://github.com/LLazyEmail/markdown-regex/compare/v1.2.0...v2.0.0-beta.1
[1.2.0]: https://github.com/LLazyEmail/markdown-regex/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/LLazyEmail/markdown-regex/releases/tag/v1.1.0
