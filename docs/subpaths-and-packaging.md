# Subpaths and packaging

How the `markdown-regex` repository is laid out, what the published npm
package contains, and how each entry point resolves for ESM `import`,
CommonJS `require`, TypeScript and bundlers.

Everything on this page was checked against the root `package.json`,
`pnpm-workspace.yaml`, `tsup.config.ts`, the `src/*.ts` entry files and the
`dist/` output of `pnpm run build` (version 2.2.12, Node 24, TypeScript 5.9).
`tests/subpaths-and-packaging.test.ts` re-checks the packaging facts on every
CI run.

For the patterns and helper functions themselves, see
`docs/patterns-reference.md` (added in #485) and
[`llms-full.txt`](../llms-full.txt). For feature guides, see
[`docs/frontmatter.md`](./frontmatter.md) and [`docs/blocks.md`](./blocks.md).

## Contents

- [Repository layout](#repository-layout)
- [Entry points](#entry-points)
- [The `exports` map](#the-exports-map)
- [ESM vs CommonJS](#esm-vs-commonjs)
- [TypeScript declarations](#typescript-declarations)
- [Browsers and bundlers](#browsers-and-bundlers)
- [What gets published](#what-gets-published)
- [Using each subpath](#using-each-subpath)
- [A multi-subpath pipeline](#a-multi-subpath-pipeline)
- [Gotchas](#gotchas)

## Repository layout

The repository is a pnpm workspace (`pnpm-workspace.yaml`: `.` plus
`packages/*`) orchestrated by Turborepo (`turbo.json`).

| Location               | Package                       | Published?             | Role                                                                               |
| ---------------------- | ----------------------------- | ---------------------- | ---------------------------------------------------------------------------------- |
| `.`                    | `markdown-regex`              | yes, to npm            | Public package: root entry, four subpaths, CLI                                     |
| `packages/core`        | `@markdown-regex/core`        | no (`"private": true`) | `REGEXP_*` constants, `extract*` helpers, factories, `isParsable`, cleanup regexes |
| `packages/frontmatter` | `@markdown-regex/frontmatter` | no (`"private": true`) | `parseFrontmatter`                                                                 |
| `packages/blocks`      | `@markdown-regex/blocks`      | no (`"private": true`) | `extractCustomBlocks` and the block rule registry                                  |
| `packages/email`       | `@markdown-regex/email`       | no (`"private": true`) | `prepareForEmail` (identity stub), `EMAIL_PACKAGE_VERSION`                         |

The public entry files in `src/` are thin re-exports of those workspace
packages:

| Entry file           | Public specifier             | Re-exports from                               |
| -------------------- | ---------------------------- | --------------------------------------------- |
| `src/index.ts`       | `markdown-regex`             | `@markdown-regex/core`                        |
| `src/cleanup.ts`     | `markdown-regex/cleanup`     | `@markdown-regex/core` (its cleanup patterns) |
| `src/frontmatter.ts` | `markdown-regex/frontmatter` | `@markdown-regex/frontmatter`                 |
| `src/blocks.ts`      | `markdown-regex/blocks`      | `@markdown-regex/blocks`                      |
| `src/email.ts`       | `markdown-regex/email`       | `@markdown-regex/email`                       |
| `src/cli.ts`         | `markdown-regex` CLI (`bin`) | `@markdown-regex/core`                        |

`tsup.config.ts` sets `noExternal: [/^@markdown-regex\//]`, so tsup **bundles**
the private workspace packages into `dist/`. The published tarball therefore
has no `@markdown-regex/*` runtime dependency, and those packages must not be
installed or published separately. They are still versioned together with
`markdown-regex` through the Changesets `fixed` group in
`.changeset/config.json`.

Inside the repository, `tsconfig.json` and `vitest.config.ts` map
`@markdown-regex/*` to `packages/*/src/*.ts` with path aliases, so tests and
type checks run against the TypeScript sources. Consumers only ever see the
built `dist/` files.

## Entry points

| Specifier                    | Runtime exports                                                                                                                                                                      | Types exported                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `markdown-regex`             | 22 `REGEXP_*` constants, `extract`, `extractLinks`, `extractImages`, `extractHeaders`, `header`, `link`, `image`, `strong`, `italic`, `fencedCode`, `ulList`, `olList`, `isParsable` | `ExtractResult`, `ParsableResult` |
| `markdown-regex/cleanup`     | `REGEXP_EMPTY_BLOCKQUOTE`, `REGEXP_EMPTY_UL`, `REGEXP_EMPTY_OL`                                                                                                                      | —                                 |
| `markdown-regex/frontmatter` | `parseFrontmatter`                                                                                                                                                                   | `FrontmatterResult`               |
| `markdown-regex/blocks`      | `REGEXP_CUSTOM_BLOCK`, `extractCustomBlocks`, `registerBlockRule`, `clearBlockRules`, `listBlockRules`                                                                               | `CustomBlock`, `BlockRule`        |
| `markdown-regex/email`       | `prepareForEmail`, `EMAIL_PACKAGE_VERSION`                                                                                                                                           | —                                 |

There is no default export on any entry point. The three cleanup regexes are
also re-exported from the root, so `markdown-regex/cleanup` is a smaller
import for code that only post-processes HTML. The other three subpaths
(`frontmatter`, `blocks`, `email`) are **not** re-exported from the root.

Behaviour details for each export live elsewhere:
[`docs/frontmatter.md`](./frontmatter.md), [`docs/blocks.md`](./blocks.md),
and the per-pattern reference in #485.

## The `exports` map

From the root `package.json`:

```json
"type": "module",
"main": "./dist/index.cjs",
"module": "./dist/index.js",
"types": "./dist/index.d.ts",
"browser": "./dist/index.global.js",
"exports": {
  ".": {
    "types": "./dist/index.d.ts",
    "browser": "./dist/index.global.js",
    "import": "./dist/index.js",
    "require": "./dist/index.cjs",
    "default": "./dist/index.js"
  },
  "./cleanup":     { "types": "./dist/cleanup.d.ts",     "import": "./dist/cleanup.js",     "require": "./dist/cleanup.cjs",     "default": "./dist/cleanup.js" },
  "./frontmatter": { "types": "./dist/frontmatter.d.ts", "import": "./dist/frontmatter.js", "require": "./dist/frontmatter.cjs", "default": "./dist/frontmatter.js" },
  "./blocks":      { "types": "./dist/blocks.d.ts",      "import": "./dist/blocks.js",      "require": "./dist/blocks.cjs",      "default": "./dist/blocks.js" },
  "./email":       { "types": "./dist/email.d.ts",       "import": "./dist/email.js",       "require": "./dist/email.cjs",       "default": "./dist/email.js" }
}
```

(The four subpath objects are written on one line each here for readability;
in `package.json` they are multi-line.)

How Node picks a target, in order of the conditions listed:

1. `types` is used by TypeScript only; Node ignores it at runtime.
2. `browser` (root only) is used when the `browser` condition is active.
3. `import` is used for ESM `import` / `import()`.
4. `require` is used for CommonJS `require()`.
5. `default` is the fallback for any other resolver and points at the ESM file.

The legacy top-level fields (`main`, `module`, `types`, `browser`) describe
only the root entry and exist for older tools that ignore `exports`.

## ESM vs CommonJS

tsup builds every entry in three formats (`format: ['cjs', 'esm', 'iife']`):

| Format   | File name                | Used by                                                 |
| -------- | ------------------------ | ------------------------------------------------------- |
| ESM      | `dist/<entry>.js`        | `import` and `default` conditions                       |
| CommonJS | `dist/<entry>.cjs`       | `require` condition; `main` for the root                |
| IIFE     | `dist/<entry>.global.js` | `browser` condition / `browser` field for the root only |

Both module systems expose the same named exports. The CJS builds are wrapped
by tsup's `__toCommonJS` helper, so `require("markdown-regex/...")` returns an
object with `__esModule: true` and one property per named export. Named
destructuring works directly:

```js
// ESM
import { extractLinks } from "markdown-regex";
import { parseFrontmatter } from "markdown-regex/frontmatter";

// CommonJS
const { extractLinks } = require("markdown-regex");
const { parseFrontmatter } = require("markdown-regex/frontmatter");
```

Because the package declares `"type": "module"`, the `.cjs` extension is what
marks the CommonJS files; the ESM files can keep the plain `.js` extension.

Each entry is bundled separately (`splitting: false`), so importing a subpath
does not load the root bundle. One consequence: `markdown-regex/blocks` keeps
its own copy of the fenced-code pattern and its own block-rule registry,
independent of anything imported from the root.

## TypeScript declarations

tsup (`dts: true`) emits both `dist/<entry>.d.ts` and `dist/<entry>.d.cts`.
The `exports` map points every `types` condition at the `.d.ts` file. The
`.d.cts` files are shipped but not referenced by `exports`. For the four
subpaths, `.d.ts` and `.d.cts` are identical; `index.d.ts` and
`index.d.cts` differ only in the extension of their re-export of the cleanup
regexes (`from './cleanup.js'` vs `from './cleanup.cjs'`).

Resolution checked with TypeScript 5.9.3:

| Consumer                          | `moduleResolution`              | Result                                                                                                                       |
| --------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ESM `.ts` / `.mts` using `import` | `node16`, `nodenext`, `bundler` | root and all four subpaths resolve to `dist/*.d.ts`                                                                          |
| CJS `.cts` using `require`        | `node16`, `nodenext`            | root and all four subpaths resolve to `dist/*.d.ts`                                                                          |
| Any                               | `node` / `node10` (legacy)      | root resolves through the top-level `types` field, but subpaths fail with TS2307 because legacy resolution ignores `exports` |

```ts
import { extract, type ExtractResult } from "markdown-regex";
import {
  parseFrontmatter,
  type FrontmatterResult,
} from "markdown-regex/frontmatter";
import { extractCustomBlocks, type CustomBlock } from "markdown-regex/blocks";
```

If a project still uses `"moduleResolution": "node"`, switch to `"node16"`,
`"nodenext"` or `"bundler"` to get types for the subpaths.

## Browsers and bundlers

- **Root entry.** The `browser` condition and the top-level `browser` field
  both point at `dist/index.global.js`, an IIFE bundle that defines the global
  `MarkdownRegex` (tsup `globalName`). Bundlers that enable the `browser`
  condition therefore receive the IIFE file for `markdown-regex`. Bundlers that
  do not set `browser` use `dist/index.js` (ESM), which is the normal choice
  for tree-shaking; the package declares `"sideEffects": false`.
- **Subpaths.** `cleanup`, `frontmatter`, `blocks` and `email` have no
  `browser` condition, so they always resolve to their ESM or CJS file. The
  build still writes `dist/<subpath>.global.js`, but nothing in `package.json`
  references those files.
- **Direct file paths.** `exports` blocks deep imports such as
  `markdown-regex/dist/index.js` unless a bundler is configured to ignore
  `exports`. Import by specifier instead.

Node's own `--conditions=browser` flag follows the same rules: the root
resolves to `dist/index.global.js`, while `markdown-regex/blocks` still
resolves to `dist/blocks.js`.

## What gets published

`package.json` `"files"` lists `dist`, `README.md`, `LICENSE`,
`llms.txt`, `llms-full.txt`, `AGENTS.md` and `SKILL.md`. npm always adds
`package.json`.

The root `.npmignore` also lists `tests`, `examples` and other development
files. With a `files` allow-list present, npm decides the tarball content
from `files`.

`npm pack --dry-run` / `pnpm pack --dry-run` on a fresh build lists:

- `package.json`, `README.md`, `LICENSE`, `llms.txt`, `llms-full.txt`,
  `AGENTS.md`, `SKILL.md`
- for each of `index`, `cleanup`, `frontmatter`, `blocks`, `email`:
  `.js`, `.js.map`, `.cjs`, `.cjs.map`, `.global.js`,
  `.global.js.map`, `.d.ts`, `.d.cts`
- `dist/cli.js` and `dist/cli.js.map` (the `bin` entry)

and does **not** list anything under `tests/`, `examples/`, `packages/`,
`src/`, `docs/` or `fixtures/`.

`dist/` is gitignored. `prepublishOnly` runs
`pnpm exec turbo run build test && pnpm run typecheck`, so a publish always
rebuilds `dist/` first.

The CLI is exposed as `"bin": { "markdown-regex": "./dist/cli.js" }`.
`dist/cli.js` starts with `#!/usr/bin/env node`, and the `build` script
marks it executable.

## Using each subpath

Install once:

```bash
npm install markdown-regex
```

The package requires Node `>=20` (`engines`).

### Root: `markdown-regex`

```js
import { extract, extractLinks } from "markdown-regex";

const result = extract("# Title\n\n[Docs](https://example.com)");
// result.headers -> [{ level: 1, text: "Title" }]
// result.links   -> [{ text: "Docs", url: "https://example.com" }]
```

### `markdown-regex/cleanup`

HTML cleanup patterns for the output of a Markdown-to-HTML pass (they match
HTML, not Markdown):

```js
import {
  REGEXP_EMPTY_UL,
  REGEXP_EMPTY_OL,
  REGEXP_EMPTY_BLOCKQUOTE,
} from "markdown-regex/cleanup";

html = html
  .replace(REGEXP_EMPTY_UL, "")
  .replace(REGEXP_EMPTY_OL, "")
  .replace(REGEXP_EMPTY_BLOCKQUOTE, "");
```

### `markdown-regex/frontmatter`

```js
import { parseFrontmatter } from "markdown-regex/frontmatter";

const { data, content, hasFrontmatter } = parseFrontmatter(source);
// run the root extractors on `content` so the YAML is not scanned as Markdown
```

See [`docs/frontmatter.md`](./frontmatter.md) for the supported YAML subset.

### `markdown-regex/blocks`

```js
import {
  extractCustomBlocks,
  registerBlockRule,
  clearBlockRules,
} from "markdown-regex/blocks";
```

See [`docs/blocks.md`](./blocks.md) for fence-first matching and rule order.

### `markdown-regex/email`

```js
import { prepareForEmail, EMAIL_PACKAGE_VERSION } from "markdown-regex/email";

prepareForEmail(markdown); // currently returns the input unchanged
```

`prepareForEmail` is an identity stub until dedicated email rendering lands.
`EMAIL_PACKAGE_VERSION` is a constant inside `packages/email/src/index.ts`
and is not bumped with the package version (it reads `"2.1.1"` while the
package is `2.2.12`), so do not use it to detect the installed version; read
`markdown-regex`'s version from your lockfile or the npm registry instead.

### CLI

```bash
npx markdown-regex links README.md
cat README.md | npx markdown-regex extract
```

Modes are `links`, `headers`, `images` and `extract`; output is JSON.
See [`examples/recipes/cli-usage.sh`](../examples/recipes/cli-usage.sh).

## A multi-subpath pipeline

A typical document pipeline splits frontmatter first, finds custom blocks in
the body, then runs the root extractors on the body and on each block:

```js
import { extract, extractLinks } from "markdown-regex";
import { parseFrontmatter } from "markdown-regex/frontmatter";
import { extractCustomBlocks } from "markdown-regex/blocks";

export function analyse(source) {
  const { data, content } = parseFrontmatter(source);
  const blocks = extractCustomBlocks(content).map((block) => ({
    name: block.name,
    links: extractLinks(block.body),
  }));
  return { data, blocks, summary: extract(content) };
}
```

The same pipeline in CommonJS:

```js
const { extractLinks } = require("markdown-regex");
const { parseFrontmatter } = require("markdown-regex/frontmatter");
const { extractCustomBlocks } = require("markdown-regex/blocks");
```

More runnable samples are in [`examples/recipes/`](../examples/recipes/README.md),
in particular `frontmatter-and-blocks.mjs`.

## Gotchas

- **Build before importing locally.** `dist/` is gitignored, so in a fresh
  clone run `pnpm run build` before running anything that imports
  `dist/` (for example the recipes).
- **`markdown-regex/package.json` is not exported.** With an `exports` map
  that does not list `./package.json`, reading it fails with
  `ERR_PACKAGE_PATH_NOT_EXPORTED`.
- **Unknown subpaths fail.** Only `.`, `./cleanup`, `./frontmatter`,
  `./blocks` and `./email` are exported.
- **Legacy TypeScript resolution** (`moduleResolution: "node"`) cannot find
  types for the subpaths; see [TypeScript declarations](#typescript-declarations).
- **Shared regex state.** Exported `REGEXP_*` constants are global regexes;
  their `.lastIndex` persists between calls. Prefer the `extract*` helpers
  or the factory functions. Details are in the patterns reference
  (`docs/patterns-reference.md`, #485).
