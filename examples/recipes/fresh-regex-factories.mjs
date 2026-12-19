/**
 * Recipe: avoid shared `.lastIndex` state with the regex factories.
 *
 * Every exported `REGEXP_*` constant is a single global (`g`) RegExp shared by
 * the whole process. After `.test()` / `.exec()` succeeds, `.lastIndex` moves
 * past the match, so the next call on another string starts mid-string and can
 * miss a match. The factories (`header()`, `link()`, ...) return a new RegExp
 * instance on every call, so each check starts at 0.
 *
 * Self-checking: throws (non-zero exit) if the output changes.
 *
 * Run: pnpm run build && node examples/recipes/fresh-regex-factories.mjs
 */
import assert from "node:assert/strict";
import { REGEXP_HEADER, header } from "../../dist/index.js";

const docs = ["# Intro", "# Setup", "# Usage"];

// Shared constant: reset once, then test three different strings.
REGEXP_HEADER.lastIndex = 0;
const shared = docs.map((d) => REGEXP_HEADER.test(d));

// Factory: a fresh instance per check, no reset needed.
const fresh = docs.map((d) => header().test(d));

assert.deepEqual(shared, [true, false, true]);
assert.deepEqual(fresh, [true, true, true]);

console.log("shared REGEXP_HEADER.test():", shared);
console.log("header().test():            ", fresh);
