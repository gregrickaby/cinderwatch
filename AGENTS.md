# Cinderwatch

Greg's version of Cinderwatch. The repo started from kevintngo/cinderwatch. `origin` is gregrickaby/cinderwatch (public). It does not track upstream.

## Layout

- `index.html` is the Vite source page. `src/*.ts` are strict TypeScript ES modules; `src/main.ts` is the entry and `src/types.ts` holds the shared types. `npm run build` writes one self-contained `dist/index.html` (not committed), which the Pages, Android and iOS workflows build and ship.
- Logic with unit tests is split from drawing code: `waves`, `economy`, `combat`, `command-score`, `layout`, `util`, `leaderboard`, `leaderboard-rows`, `initials`, `challenge`, `share`, `rewards`, `save` and `jam`. Add a new logic file to the coverage list in `vitest.config.ts`.
- `worker/` is the leaderboard API, a Cloudflare Worker with a D1 database. No workflow deploys it. Its blocklist must match the one in `src/leaderboard.ts`.
- `android/` and `ios/` are thin web view apps around `dist/index.html`. The Android app has no internet permission, so it can't reach the leaderboard.
- `tools/*.ts` are strict TypeScript ES modules that plain `node` runs by stripping the types, so imports need the `.ts` extension. [docs/tools.md](docs/tools.md) covers their usage and the `#key=value` URL flags (`HASH` in `src/util.ts`).
- `window.__cw` is the page test API (`G`, `R`, `CAM`, `UI`, `REC`, `score`, `step`, `tick`).
- Functions in `src/` are 150 lines or shorter; oxlint fails on longer ones, tests excepted. Split by step, never with a disable comment ([ADR 0002](docs/adr/0002-150-line-functions-in-src.md)).
- Modules export functions and typed state objects, never IIFE namespaces ([ADR 0001](docs/adr/0001-modules-not-iife-namespaces.md)).

## Checks

- Fast: `npm run check` runs the typecheck, oxlint, `npm test` and the oxfmt check; lefthook runs it before each push. `npm run format` fixes formatting. `npm test` runs Vitest, with 95% coverage required on the logic files, and the Worker's and release script's tests.
- Browser: `npm run qa [name ...]` runs the fifteen `tools/check-*.ts` checks (or the named ones) against one Vite dev server and prints `ok` or one line per failure. Each check also runs alone and prints `ok` or what failed. The checks and `balance.ts` start their own server, so they need no build and no `npm run dev`. Only `tools/check-dist.ts` needs a build. CI doesn't run `npm run qa`, so a change to the game or its tools passes it locally before a push.
- Regression gate, for a change that should not alter gameplay: `V=1 B=1 node tools/balance.ts 1-8 40` must match `docs/balance/jam-1-8.txt` byte for byte. Runs are deterministic.
- Frame compare, for a change that should not alter the look: `node tools/compare-frames.ts` draws 41 scenes and must print `ok` against `origin/main`.
- Balance: `V=1 B=1 node tools/balance.ts <seeds> 200` plays headless runs with the AI commander. One seed takes about 30 s, and up to 8 can run in parallel, or 3 while browser checks or other balance runs are going. Use a 200-minute cap so runs end in defeat. Score a run against the upstream PR #3 baseline with `node tools/score-balance.ts docs/balance/pr3-48.txt run.txt 5 7`. Compare by battlefield, never by wave number.
- Judge a change to jams with `JAMS=1` runs and `node tools/jam-summary.ts before.txt after.txt`.
- Balance runs are chaotic: one changed line can flip a seed from battlefield 13 to battlefield 1. Judge a change on 48 seeds (`docs/balance/pr3-48.txt` is the baseline) and check it on held-out seeds; even 24 seeds can mislead.
- Before setting a balance target or choosing a lever, read the baseline numbers and find which variable drives the metric. Targets come from the baseline, not from a guess.
- CI runs `npm run check`, the build and `node tools/check-dist.ts` on each PR. Pages runs `npm run check` again before it deploys.
- Only CI builds the Android and iOS apps. Never build them locally.
- A Pages run that fails in `deploy-pages` with 'try again later' is GitHub's side. Start a fresh run with `gh workflow run Pages --ref main`; a failed-only rerun fails on a duplicate artifact.

## Game rules

- Balance changes come with a before and after `tools/balance.ts` run, saved in `docs/balance/`.
- `docs/decisions.md` lists what the user decided or rejected, with the date and their words. Read it before proposing anything.
- `docs/techniques.md` has one heading per approach tried, with its result. Read it before balance, camera or rendering work, and add an entry at the end in the same commit. Never use a table: the formatter pads every row to the longest one, so one entry can rewrite the whole file.
- A decision future work must respect gets an ADR, `docs/adr/NNNN-slug.md`, from `docs/adr/template.md`.
- The user judges fun and feel by playing; reports never do.
- Desktop-only behavior goes behind `isDesktop()`. Mobile behavior stays unchanged unless the user asks.

## Review

Local reviews and the GitHub review both follow [docs/review.md](docs/review.md). The review (`.github/workflows/claude-code-review.yml`) runs when a PR opens, gets a push, reopens or leaves draft. It is skipped for Dependabot, forks and drafts. Docs-only PRs are reviewed too. Its check fails when no review was posted, as on a PR that edits that workflow. `.github/workflows/claude.yml` answers `@claude` in issues and PR comments. Both use the `CLAUDE_CODE_OAUTH_TOKEN` secret.

- Mobile and touch paths must behave exactly as before unless the slice says otherwise.
- The AI commander must still play a full run headless.
- New UI is drawn on the HUD canvas with the `PX` font and `plate()`, never DOM with system fonts. QA puts a screenshot of it next to an existing HUD plate before passing its look.

## Commits

- Ships by PR: work on a branch (`issue-<n>` for an issue), open a PR with `gh pr create`, and never commit or push to `main`. `claude[bot]` reviews and approves. The agent that opened the PR then turns on auto-merge (`gh pr merge --auto --merge`), but only once `claude[bot]` has approved the latest commit and each finding is fixed or answered. A green `claude-review` check is not an approval. Turn auto-merge off before another push. Greg merges two kinds of PR: `/release` version PRs, and PRs that edit `claude-code-review.yml`, which get no review. A merge that changes the game deploys to Pages.
- Plain conventional commits, no trailers. `dist/` is never committed.
- Release notes cover every player-facing change since the previous release, which can be older than the previous tag (`v1.0.1` has no release). `node tools/release.ts status` lists the commits. Account for each player-facing one of any type, not just the latest PR.
