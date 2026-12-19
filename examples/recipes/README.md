# Recipes

Copy-paste samples for humans and AI agents. Build first: `npm run build`.

| File | Intent |
| --- | --- |
| [links-only.mjs](./links-only.mjs) | JSON list of links |
| [toc-headers.mjs](./toc-headers.mjs) | Flat TOC from ATX headers |
| [strip-code-then-match.mjs](./strip-code-then-match.mjs) | Why `extractLinks` beats raw `REGEXP_LINK` |
| [frontmatter-and-blocks.mjs](./frontmatter-and-blocks.mjs) | `parseFrontmatter` + `extractCustomBlocks` + links per block (self-checking) |
| [doc-audit.mjs](./doc-audit.mjs) | Docs audit: missing alt text, duplicate headers, skipped levels, repeated links (self-checking) |
| [fresh-regex-factories.mjs](./fresh-regex-factories.mjs) | Shared `.lastIndex` pitfall vs `header()` factories (self-checking) |
| [cli-usage.sh](./cli-usage.sh) | JSON CLI from a shell script, with `jq` (self-checking, needs `jq`) |

The self-checking recipes use `node:assert/strict` (or `test` in bash) and exit
non-zero if their documented output changes, so they double as smoke tests:

```bash
pnpm run build
for f in examples/recipes/*.mjs examples/*.js; do node "$f" > /dev/null || echo "FAILED $f"; done
bash examples/recipes/cli-usage.sh > /dev/null && echo "cli-usage OK"
```
