/**
 * Recipe: audit a Markdown document for common docs problems.
 *
 * Reports:
 * - images with empty alt text
 * - duplicate header texts (they produce duplicate anchor IDs)
 * - skipped header levels (e.g. h1 → h3)
 * - links that appear more than once
 *
 * Note: `extractLinks()` also returns the `[alt](url)` part of image syntax
 * (`![alt](url)`), so images are filtered out of the link list here.
 * Self-checking: throws (non-zero exit) if the output changes.
 *
 * Run: pnpm run build && node examples/recipes/doc-audit.mjs [file.md]
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extract } from "../../dist/index.js";

const sample = `# Guide

## Install

![logo](./logo.png)
![](./banner.png)

See the [docs](https://example.com/docs) and [again](https://example.com/docs).

#### API

## Install
`;

/** @param {string} markdown */
export function audit(markdown) {
  const result = extract(markdown);

  const missingAlt = result.images
    .filter((img) => img.alt.trim() === "")
    .map((img) => img.url);

  const seen = new Map();
  for (const h of result.headers)
    seen.set(h.text, (seen.get(h.text) ?? 0) + 1);
  const duplicateHeaders = [...seen]
    .filter(([, n]) => n > 1)
    .map(([text]) => text);

  const skippedLevels = [];
  for (let i = 1; i < result.headers.length; i++) {
    const prev = result.headers[i - 1];
    const cur = result.headers[i];
    if (cur.level > prev.level + 1) {
      skippedLevels.push(
        `"${prev.text}" (h${prev.level}) → "${cur.text}" (h${cur.level})`
      );
    }
  }

  const imageUrls = new Set(result.images.map((img) => img.url));
  const linkCounts = new Map();
  for (const l of result.links) {
    if (imageUrls.has(l.url)) continue;
    linkCounts.set(l.url, (linkCounts.get(l.url) ?? 0) + 1);
  }
  const repeatedLinks = [...linkCounts]
    .filter(([, n]) => n > 1)
    .map(([url]) => url);

  return { missingAlt, duplicateHeaders, skippedLevels, repeatedLinks };
}

const file = process.argv[2];
const report = audit(file ? readFileSync(file, "utf8") : sample);

if (!file) {
  assert.deepEqual(report, {
    missingAlt: ["./banner.png"],
    duplicateHeaders: ["Install"],
    skippedLevels: ['"Install" (h2) → "API" (h4)'],
    repeatedLinks: ["https://example.com/docs"],
  });
}

console.log(JSON.stringify(report, null, 2));
