/**
 * Recipe: read YAML frontmatter, then find flat `:::name` custom blocks in the body.
 *
 * Combines the two subpaths `markdown-regex/frontmatter` and
 * `markdown-regex/blocks` with the root `extractLinks` helper.
 * Self-checking: throws (non-zero exit) if the output changes.
 *
 * Run: pnpm run build && node examples/recipes/frontmatter-and-blocks.mjs
 */
import assert from "node:assert/strict";
import { extractLinks } from "../../dist/index.js";
import { parseFrontmatter } from "../../dist/frontmatter.js";
import {
  clearBlockRules,
  extractCustomBlocks,
  registerBlockRule,
} from "../../dist/blocks.js";

const doc = `---
title: Release notes
tags:
  - release
  - docs
draft: false
---
# Release notes

:::tip
Read the [upgrade guide](https://example.com/upgrade).
:::

\`\`\`md
:::note
Inside a code fence, so this is not a custom block.
:::
\`\`\`

:::warning
Back up first. See [backup](https://example.com/backup).
:::
`;

// 1. Split frontmatter from the Markdown body.
const { data, content, hasFrontmatter } = parseFrontmatter(doc);
assert.equal(hasFrontmatter, true);
assert.deepEqual(data, {
  title: "Release notes",
  tags: ["release", "docs"],
  draft: false,
});

// 2. Custom blocks are matched on the body only; `:::` inside a fence is ignored.
const inDocumentOrder = extractCustomBlocks(content);
assert.deepEqual(
  inDocumentOrder.map((b) => b.name),
  ["tip", "warning"]
);

// 3. Registered rules control the order (lower `order` runs first).
registerBlockRule({ name: "warning", order: 1 });
registerBlockRule({ name: "tip", order: 2 });
const byRule = extractCustomBlocks(content);
assert.deepEqual(
  byRule.map((b) => b.name),
  ["warning", "tip"]
);
clearBlockRules();

// 4. Each block body can be inspected with the normal extract helpers.
const linksByBlock = Object.fromEntries(
  inDocumentOrder.map((b) => [b.name, extractLinks(b.body).map((l) => l.url)])
);
assert.deepEqual(linksByBlock, {
  tip: ["https://example.com/upgrade"],
  warning: ["https://example.com/backup"],
});

console.log(JSON.stringify({ frontmatter: data, linksByBlock }, null, 2));
