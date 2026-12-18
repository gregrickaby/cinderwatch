# Cinderwatch

Greg's version of Cinderwatch. The repo started from kevintngo/cinderwatch. `origin` is gregrickaby/cinderwatch (public). It does not track upstream.

## Layout

- `index.html` is the Vite source page. `src/*.ts` are strict TypeScript ES modules; `src/main.ts` is the entry and `src/types.ts` holds the shared types. `npm run build` writes one self-contained `dist/index.html` (not committed), which Pages, Android and iOS CI build and ship.
- `tools/*.js` are CommonJS (`tools/package.json`) and load `dist/index.html` in headless Chrome unless `FILE=` says otherwise.
- `window.__cw` is the page test API (`G`, `R`, `CAM`, `UI`, `step`, `tick`). `HASH` (`src/util.ts`) reads `#key=value` flags such as `level=`, `k=`, `cam=`, `desk=`.

## Checks

- Fast: `npm run check` (tsc typecheck, oxlint, `npm test` and oxfmt; lefthook runs it before each push), `npm run build`, then any `tools/check-*.js` script (each prints `ok` or what failed). `npm run format` fixes formatting. `npm test` runs Vitest with 95% coverage on the logic files listed in `vitest.config.ts`.
- Regression gate (phase 3, no logic change): `V=1 B=1 node tools/balance.js 1-8 40` must match `docs/balance/pre-vite-1-8.txt` byte for byte. Runs are deterministic.
- Balance: `V=1 B=1 node tools/balance.js <seeds> 200` plays headless runs with the AI commander. One seed takes about 30 s, and up to 8 can run in parallel. Use a 200-minute cap so runs end in defeat. Score a run against PR #3 with `node tools/score-balance.js docs/balance/pr3-48.txt run.txt 5 7`. Compare by battlefield, never by wave number.
- Balance runs are chaotic: one changed line can flip a seed from battlefield 13 to battlefield 1. Judge a change on 48 seeds (`docs/balance/pr3-48.txt` is the PR #3 reference) and check it on held-out seeds; even 24 seeds can mislead.
- Before setting a balance target or choosing a lever, read the baseline numbers and find which variable drives the metric. Targets come from the baseline, not from a guess.
- CI also runs `node tools/check-dist.js` after the build. Pages runs `npm run check` before it deploys.
- CI builds the Pages site and the Android and iOS apps. Never run those builds locally.
- A Pages run that fails in `deploy-pages` with 'try again later' is GitHub's side. Start a fresh run with `gh workflow run Pages --ref main`; a failed-only rerun fails on a duplicate artifact.

## Game rules

From `~/.claude/templates/game-agents.md`, where they fit an upstream codebase we don't restructure:

- Balance changes come with a before and after `tools/balance.js` run, saved in `docs/balance/`.
- `docs/decisions.md` lists what the user decided or rejected, with the date and their words. Read it before proposing anything.
- A decision future work must respect gets an ADR, `docs/adr/NNNN-slug.md`, from `docs/adr/template.md`.
- The user judges fun and feel by playing; reports never do.
- Desktop-only behavior goes behind `isDesktop()`. Mobile behavior stays unchanged unless the user asks.

## Review

Local reviews and the GitHub review both follow [docs/review.md](docs/review.md). The review (`.github/workflows/claude-code-review.yml`) runs when a PR opens, gets a push, reopens or leaves draft. It is skipped for Dependabot, forks, drafts and docs-only PRs. Its check fails when no review was posted, as on a PR that edits that workflow. `.github/workflows/claude.yml` answers `@claude` in issues and PR comments. Both use the `CLAUDE_CODE_OAUTH_TOKEN` secret.

- Mobile and touch paths must behave exactly as before unless the slice says otherwise.
- The AI commander must still play a full run headless.
- New UI is drawn on the HUD canvas with the `PX` font and `plate()`, never DOM with system fonts. QA puts a screenshot of it next to an existing HUD plate before passing its look.

## Commits

- Ships by PR: work on a branch (`issue-<n>` for an issue), open a PR with `gh pr create`, and never commit or push to `main`. Greg reviews and merges. CI runs on each PR; the merge deploys to Pages.
- Plain conventional commits, no trailers. `dist/` is never committed.
