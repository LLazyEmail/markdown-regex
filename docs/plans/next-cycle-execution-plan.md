# Next-cycle execution plan

Status: proposed for Arthur's approval. Snapshot taken on 2026-12-29
(Europe/Kiev) against `main` at `bd20290`. This plan extends
[PLAN.md](../../PLAN.md); the existing roadmap remains in place.

## 1. Current state snapshot

- **Version:** `markdown-regex` 2.2.14 in `package.json`; npm `latest` is also
  2.2.14. The four private workspace packages under `packages/*` are also
  2.2.14 and are bundled into the single published package. Node.js `>=20`;
  package manager pnpm 12.31.0.
- **Default branch:** `main`. GitHub reports no repository rulesets and no
  branch protection on `main`.
- **Public API:** `package.json` exports the root plus `./cleanup`,
  `./frontmatter`, `./blocks`, and `./email`, and the `markdown-regex` CLI.
  `prepareForEmail` is still an identity stub; nested blocks and email remark
  rendering are tracked in [#407](https://github.com/LLazyEmail/markdown-regex/issues/407).

### Workflows in `.github/workflows/`

| Workflow                             | Role                                                                                                                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                             | On pushes to `main` and all PRs: Node 20, 22, and 24; frozen pnpm install; lint; affected Turbo typecheck, build, and test; public build; root and core coverage gates (80% lines, statements, functions). |
| `fixtures.yml`                       | Real-world fixture snapshots on every PR, nightly, and manually; Node 26.                                                                                                                                  |
| `add-bot-changeset.yml`              | Adds a patch changeset to Renovate and Dependabot dependency PRs via `scripts/add-bot-changeset.sh`.                                                                                                       |
| `add-changeset.yml`                  | Manual workflow that opens a changeset PR.                                                                                                                                                                 |
| `changesets.yml`                     | On push to `main`, opens or updates the Version packages PR; after that PR merges, tags the release and dispatches publishing.                                                                             |
| `npm-publish.yml`                    | Typechecks, builds, tests, runs `pnpm pack --dry-run`, and publishes with provenance using npm trusted publishing. Supports a manual `dry_run`.                                                            |
| `auto-rebase-prs.yml`                | Keeps open PRs current; see below.                                                                                                                                                                         |
| `codeql-analysis.yml`, `semgrep.yml` | Security scans on pushes to `main` and weekly.                                                                                                                                                             |
| `eslint.yml`, `node.js.yml`          | Disabled legacy workflows; manual trigger only, jobs set to `if: false`.                                                                                                                                   |

### Auto-rebase

LLazyEmail repositories standardize on
`LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml`. This
repository already uses it: `auto-rebase-prs.yml` calls that workflow at
`@v1`, on pushes to `main`, every six hours, and on manual dispatch.
Renovate and Dependabot updates are delegated to the bots
(`delegate-bot-rebase: true`). Conflict reporting and failing-check labels are
enabled. A real rebase with force-push is available only through manual
dispatch with `rebase-conflicts`.

The latest auto-rebase run on `bd20290`
([run 52390351048](https://github.com/LLazyEmail/markdown-regex/actions/runs/52390351048))
failed because updating #492 returned "expected head sha didn't match current
head ref"; #492 is now up to date. The same run left #487 and #482 alone
because GitHub reported them as clean, even though both are 10 commits behind.
It reported that #478 and #463 were still waiting for previously requested
Dependabot rebases.

### Health

- On `bd20290`, CI, CodeQL, Semgrep, and Version packages succeeded.
- Local checks on Node 24.24.0: `pnpm install --frozen-lockfile`,
  `pnpm run build`, `pnpm run typecheck`, and `pnpm run lint` passed.
  `pnpm test` passed 340 tests in 24 files; `pnpm run test:fixtures` passed
  16 tests.
- `tests/subpaths-and-packaging.test.ts` already checks every export target,
  ESM and CommonJS loading, TypeScript resolution, and the contents listed by
  `npm pack --dry-run`. Its installed-consumer test symlinks the repository
  root into `node_modules`.

### Downstream relationship

- [LLazyEmail/generator-markdown-to-html](https://github.com/LLazyEmail/generator-markdown-to-html)
  (`master` at `953f907`, version 1.1.0) converts Markdown to HTML with
  remark/rehype through `markdownToHtml()`. It declares Node `>=18.0.0`.
  Its files contain no reference to `markdown-regex`.
- [LLazyEmail/generate-template](https://github.com/LLazyEmail/generate-template)
  (`main` at `7d2e40f`, `@llazyemail/generate-template` 1.9.2) generates files
  through `createGenerator()` and a `TemplateRenderer`. It declares Node
  `>=22.18.0` and is published to GitHub Packages, which requires a
  `read:packages` token to install. Its files contain no reference to
  `markdown-regex`.
- The only documented user in `README.md` is
  [LLazyEmail/markdown-to-email](https://github.com/LLazyEmail/markdown-to-email).
  The checks proposed below therefore establish new interoperability coverage;
  they do not repair an existing dependency.

## 2. Open PR merge order and overlap audit

There are seven open PRs, all targeting `main`, none of them drafts. No open PR
touches `docs/plans/next-cycle-execution-plan.md`.

| PR                                                            | Change                                        | CI                                                                      | Mergeability         | Behind `main` |
| ------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------- | -------------------- | ------------- |
| [#492](https://github.com/LLazyEmail/markdown-regex/pull/492) | Changesets Version packages, 2.2.14 → 2.2.15  | Snyk passed; CI, Fixtures, and bot-changeset runs are `action_required` | MERGEABLE / UNSTABLE | 0             |
| [#487](https://github.com/LLazyEmail/markdown-regex/pull/487) | Renovate: `globals` 17.15.0 → 17.15.1         | All 6 reported checks passed                                            | MERGEABLE / CLEAN    | 10            |
| [#482](https://github.com/LLazyEmail/markdown-regex/pull/482) | Renovate: `typescript-eslint` 8.75.0 → 8.77.0 | All 6 reported checks passed                                            | MERGEABLE / CLEAN    | 10            |
| [#478](https://github.com/LLazyEmail/markdown-regex/pull/478) | Dependabot: `vite` 8.3.5 → 8.4.4              | Node 20/22/24, Fixtures, and Snyk passed; Add patch changeset failed    | CONFLICTING / DIRTY  | 49            |
| [#473](https://github.com/LLazyEmail/markdown-regex/pull/473) | Renovate: `eslint` 10.16.0 → 10.17.0          | Snyk passed; CI, Fixtures, and bot-changeset runs are `action_required` | MERGEABLE / UNSTABLE | 0             |
| [#468](https://github.com/LLazyEmail/markdown-regex/pull/468) | Renovate: `glob` 15.0.2 → 15.0.17             | Snyk passed; CI, Fixtures, and bot-changeset runs are `action_required` | MERGEABLE / UNSTABLE | 0             |
| [#463](https://github.com/LLazyEmail/markdown-regex/pull/463) | Dependabot: `minimatch` 11.0.8 → 11.0.10      | Node 20/22/24, Fixtures, and Snyk passed; Add patch changeset failed    | CONFLICTING / DIRTY  | 69            |

### File overlap

- The six dependency PRs (#487, #482, #478, #473, #468, #463) all modify
  `pnpm-lock.yaml`. Each adds its own `.changeset/renovate-pr-<number>.md`,
  and those changeset filenames do not overlap.
- #492 shares no files with the other open PRs. It deletes
  `.changeset/renovate-pr-471.md` and updates the root and four workspace
  `package.json` and `CHANGELOG.md` files. It will change automatically as
  more dependency PRs add changesets to `main`.
- Local `git merge-tree` checks agree with GitHub: only #478 and #463 conflict
  with `main`, both in `pnpm-lock.yaml`.
- Pairwise local merges between the current branches also conflict in
  `pnpm-lock.yaml` for #482 with #473, and for #473 with #468. Both #482 and
  #473 change the peer-suffixed `typescript-eslint` entries. Serialize the
  dependency PRs and refresh the next one after each merge.

### Other findings

- `main` still locks `minimatch@11.0.8` alongside `minimatch@11.0.10`.
  #473 moves every remaining `minimatch@11.0.8` entry to 11.0.10, which is the
  same change #463 makes. #463 can therefore be closed as superseded after
  #473 merges.
- #468 moves `glob` to 15.0.17 and switches its `minimatch` from 11.0.10 to
  11.0.28.
- #478 and #463 failed Add patch changeset with
  `fatal: origin/main...HEAD: no merge base`. The workflow fetches the base
  with `git fetch origin "${{ github.base_ref }}" --depth=1`, and
  `scripts/add-bot-changeset.sh` then diffs `"${BASE_REF}...HEAD"`. Both PRs
  nevertheless already contain their changeset files.
- Renovate's dashboard
  ([#2](https://github.com/LLazyEmail/markdown-regex/issues/2)) lists #487 and
  #482 as edited and blocked, because Renovate does not recognize the commit
  author of the bot-added changeset. The dashboard labels #482 as
  typescript-eslint 8.79.0, while the PR itself still proposes 8.77.0.
- Dependabot previously rejected the auto-rebase workflow's
  `@dependabot rebase` comment on #463 with "Sorry, only users with push access
  can use that command."

### Recommended order

1. **This plan PR**, whenever convenient. It shares no files with any open PR.
2. **#478** — refresh the `vite` update from current `main` and merge when green.
   Prioritize this update because `main` still locks `vite@8.3.5`. If #478
   cannot be refreshed immediately, continue with the next items and merge
   #478 as soon as it is ready.
3. **#473** — refresh its lockfile if needed, approve its waiting workflow runs,
   and merge when green.
4. **Close #463** without merging, after confirming `main` no longer locks
   `minimatch@11.0.8`.
5. **#468** — refresh its lockfile, approve or rerun workflows, merge when green.
6. **#487** — refresh if needed and merge when green.
7. **#482** — refresh its lockfile against the new ESLint version and merge when
   green. Keep 8.77.0 unless Renovate proposes a newer version and that version
   passes CI.
8. **#492, last** — wait for Changesets to include all merged changesets, approve
   its workflow runs, and merge when green. Merging it publishes to npm.

For each refresh, first dispatch `auto-rebase-prs.yml` for that PR number.
If the bot does not update it, a maintainer can request the rebase directly, or
open a replacement PR that applies only that dependency update to current
`main`, regenerates the lockfile, and links the original PR. Renovate warns
that its rebase/retry checkbox discards custom changes, so verify that the
changeset is present afterward. Do not force-push without Arthur's confirmation.

## 3. Next-cycle execution milestones

Open each new change as a small draft PR. The file sets below are disjoint so
the PRs can be reviewed independently. Where two steps would need the same
file, they are combined into one PR. Do not add runtime dependencies.
User-facing changes need their own uniquely named changeset.

### Milestone A — Clear the open PR queue

- Execute the order in section 2. No new PR is needed unless a bot cannot
  refresh a branch.
- Exit: #463 is closed as superseded, the other dependency PRs are merged or
  explicitly deferred, and the release PR has published the resulting version.

### Milestone B — Subpath export and packaging checks

- **B1. Test the actual packed tarball.** Add
  `tests/packed-tarball-install.test.ts`. Create a real tarball, extract it
  into a temporary consumer, load the root and all four subpaths through ESM
  and CommonJS, run the installed `markdown-regex` CLI in its four modes, and
  assert that the packed manifest has no runtime `dependencies`. This complements the
  dry-run and symlink checks in `tests/subpaths-and-packaging.test.ts`;
  `tests/cli.test.ts` imports `src/cli.ts` directly.
- **B2. Test the browser bundle.** Add `tests/browser-bundle.test.ts`, which
  evaluates `dist/index.global.js` in a Node `vm` context and checks that the
  `MarkdownRegex` global exposes the expected root exports and can extract a
  link. The existing packaging tests check that this file exists and is
  referenced by the `browser` condition. Leave the `exports` map unchanged,
  including the intentional absence of `./package.json`.

Both new test files are picked up automatically by `vitest.config.ts`.

### Milestone C — Downstream compatibility

- **C1. `generator-markdown-to-html`.** Add
  `scripts/compat/generator-markdown-to-html.mjs` and
  `.github/workflows/compat-generator-markdown-to-html.yml`. In a temporary
  directory, install the packed `markdown-regex` tarball and a pinned
  `generator-markdown-to-html` release. Use `parseFrontmatter` and
  `extractCustomBlocks`, render the remaining Markdown with `markdownToHtml`,
  and compare extracted links and images from the simple supported syntax with
  the rendered HTML. Include fenced-code input to confirm code-aware extraction.
  Do not assert CommonMark parity beyond what `AGENTS.md` says the library
  supports.
- **C2. `generate-template`.** Add
  `scripts/compat/generate-template.mjs` and
  `.github/workflows/compat-generate-template.yml`. Build a pinned commit of
  `LLazyEmail/generate-template` in the workflow (avoiding the GitHub Packages
  install requirement), install it with the packed `markdown-regex` tarball,
  and register a `TemplateRenderer` that parses frontmatter and returns JSON
  from `extract()`. Run it through `createGenerator()` and assert the result.
  Run this workflow on Node 24, because `generate-template` requires
  `>=22.18.0`.

Both workflows should run on PRs, weekly, and manually, with read-only
permissions. Keep these scripts outside `tests/` so the normal unit suite does
not need network access or additional dependencies.

### Milestone D — CI, auto-rebase, and agent documentation

- **D1. Fix bot changeset generation.** Change
  `.github/workflows/add-bot-changeset.yml` to fetch the base branch with full
  history instead of `--depth=1`, so the three-dot diff can find a merge base.
  Verify with a dependency PR that is behind `main`.
- **D2. Harden auto-rebase.** Keep
  `.github/workflows/auto-rebase-prs.yml` on
  `LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml`. Review
  whether the caller should skip the Changesets release branch
  `changeset-release/main`, which Changesets regenerates itself. The current
  reusable workflow does not expose a skip-branch input, so any such option
  must first be added to `LLazyEmail/pr-rebase` as an opt-in, default-off
  input in a separate PR there. Separately, Arthur can add the
  `AUTO_REBASE_TOKEN` secret described in
  [#444](https://github.com/LLazyEmail/markdown-regex/issues/444); the caller
  already uses `secrets: inherit`.
- **D3. Group lint-tooling updates.** Update `renovate.json` to group
  `eslint`, `@eslint/js`, `typescript-eslint`, and `globals` into one
  Renovate PR, reducing repeated conflicts in `pnpm-lock.yaml`. Keep automerge
  disabled.
- **D4. Refresh agent and contributor docs.** Update `AGENTS.md`,
  `CONTRIBUTING.md`, `docs/agents.md`, and `.github/PULL_REQUEST_TEMPLATE.md`
  together:
  - `AGENTS.md` says npm `latest` is 2.1.1; replace the fixed version with a
    pointer to the registry. Its follow-up still asks to open a tracking issue
    for nested blocks, which already exists as #407.
  - `AGENTS.md` describes affected Turbo runs; add that CI also always runs
    lint, builds the public package, and runs both coverage gates.
  - Document the auto-rebase caller, the Renovate limitation after bot
    changeset commits, and the new compatibility workflows.
  - `CONTRIBUTING.md` tells contributors to add regexes under `src/tags/`,
    `src/lists/`, `src/code/`, or `src/html/` and to use npm; align it with
    `AGENTS.md` (`packages/core/src/patterns/`, pnpm).
  - The PR template refers to npm commands and `src/index.d.ts`; align it with
    pnpm and the built declarations.
  - Preserve existing content where possible by correcting or annotating it.

D4 should land after C1 and C2 if it documents those workflows. All other
milestone B–D PRs can proceed in parallel after milestone A; D1 can also start
during milestone A.

### Deferred issues

There are 21 open issues. Defer feature work: nested blocks and remark
rendering (#407), the validation server (#391), and promotion (#397, #378).
Triage the remaining older issues separately without closing anything as part
of this plan. #267 has a comment saying it was reviewed and "Closing as
resolved", but the issue is still open.

## 4. Open decisions for Arthur

1. Approve the merge order in section 2, including approving the waiting
   workflow runs on #473, #468, and #492?
2. Close #463 as superseded once #473 is merged and `main` no longer contains
   `minimatch@11.0.8`?
3. Hold the release PR #492 until the dependency queue is cleared, then publish
   one patch release?
4. Add the downstream compatibility checks for `generator-markdown-to-html`
   and `generate-template` as test-only workflows, without adding either
   package as a dependency of `markdown-regex`?
5. Proceed with milestone D, including grouping lint-tooling updates in
   Renovate and proposing an opt-in release-branch skip in
   `LLazyEmail/pr-rebase`?
