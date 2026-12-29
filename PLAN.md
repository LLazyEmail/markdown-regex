# Roadmap: grow adoption (humans + AI agents)

**Repo:** [LLazyEmail/markdown-regex](https://github.com/LLazyEmail/markdown-regex)  
**npm:** [markdown-regex](https://www.npmjs.com/package/markdown-regex)  
**Last refreshed:** 2026-12-28  
**Owner:** Arthur Tkachenko (`atherdon`)

## Current snapshot (as of 2.2.14)

Most of the original P0–P2 batch has shipped. The public package is TypeScript, zero-dependency, has a CLI, ships agent docs in the tarball, has comparison + recipes + MCP example, runs Changesets with automatic versioning and provenance publish, and has coverage gates on CI.

### Done

- README hero, 30-second example, comparison table, keywords, badges.
- `SKILL.md`, agent docs (`llms.txt`, `llms-full.txt`, `AGENTS.md`, `SKILL.md`) in the published `files` list.
- `examples/recipes/` + `examples/mcp-tool-shape.ts`.
- CLI (`markdown-regex` bin: links / headers / images / extract).
- `extract()` tests + coverage thresholds (lines/statements/functions 80%).
- Changesets + Version packages workflow + npm trusted publishing (OIDC).
- Docs scaffold under `docs/` (content only; site not yet deployed).
- Hygiene: legacy JavaScript tests retired (or salvaged into TypeScript fixtures); stacked-PR preference documented in `AGENTS.md`.

### Still open

1. **Docs site** — finish the documentation-actions / Docusaurus follow-up (needs Pages enablement).
2. **Promotion** — dev.to (or similar) post, awesome-list submissions, ensure dependents (`markdown-to-email` etc.) are on current 2.x.
3. **Issue triage** — close or re-label stale issues.
4. **Pattern improvements** (non-breaking) — better nested emphasis, setext headers, or reference links if demand appears; currently documented as limitations.
5. **More real-world fixtures** — grow the snapshot suite under `fixtures/real-world/`.

## Success metrics (still relevant)

- Grow npm monthly downloads (baseline was ~100; target 1k+).
- Grow GitHub stars (baseline 10).
- External agent workflows referencing `SKILL.md` / `llms.txt`.
- Keep coverage gates green; keep Node 20/22/24 CI green.

## Preferred way of working

Prefer stacked small PRs (see `AGENTS.md`). Do not delete large sets of files in one PR — salvage useful content into the current TypeScript setup first.

Explicit non-goals for growth work: no breaking API renames without a tracking issue; no publish from draft PRs; do not delete README content — only extend and correct.
