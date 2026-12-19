# Contributing to markdown-regex

## Setup

```bash
git clone https://github.com/LLazyEmail/markdown-regex.git
cd markdown-regex
npm install
```

## Commands

```bash
npm run build        # tsup → dist/
npm test             # vitest run
npm run test:coverage
npm run typecheck
npm run lint
npm run dev          # tsup --watch
```

Node.js 20+. CI runs Node 20, 22, and 24.

## Adding a regex

Follow [AGENTS.md](./AGENTS.md). Short version:

1. Add a TypeScript regex literal under `src/tags/`, `src/lists/`, `src/code/`, or `src/html/`.
2. JSDoc it (match + non-match + capture groups).
3. Re-export from the folder index and `src/index.ts`.
4. Add a `tests/*.test.ts` file. Do not add Jest files.
5. Update `README.md` and `llms-full.txt`.

Do not put a `.js` mirror next to a `.ts` file.

## Tests

The live suite is **Vitest**. It collects `tests/**/*.test.ts` and
`packages/*/tests/**/*.test.ts`, except `tests/real-world-fixtures.test.ts`,
which runs separately via `npm run test:fixtures`.

## Pull requests

1. `npm test` and `npm run typecheck` pass.
2. New patterns have a match and a non-match test.
3. Open against `main`.

## Changelog fragments

User-facing changes should include a Changeset under `.changeset/` (see that folder's README). This prepares an auto-version flow modelled on `generate-template`. Renovate and Dependabot package updates get a patch changeset automatically; you do not need to add one on those PRs.
