# Cinderwatch (fork)

Greg's version of Cinderwatch, forked from kevintngo/cinderwatch. `origin` is gregrickaby/cinderwatch (public). It does not track upstream. Work lands on `main`.

## Layout

- `src/*.js` are joined in name order into `index.html` by `tools/build.py`. Edit `src/`, then rebuild. Commit `index.html` with every source change.
- `window.__cw` is the page test API (`G`, `R`, `CAM`, `UI`, `step`, `tick`). `HASH` (`src/00-util.js`) reads `#key=value` flags such as `level=`, `k=`, `cam=`, `desk=`.

## Checks

- Fast: `python3 tools/build.py`, then any `tools/check-*.js` script (each prints `ok` or what failed).
- Balance: `node tools/balance.js 1-8 <minutes>` plays headless runs with the AI commander. One seed takes several minutes; run batches in the background. Compare results by battlefield, never by wave number.
- CI builds only the Android and iOS apps. Never run those builds locally.

## Game rules

From `~/.claude/templates/game-agents.md`, where they fit an upstream codebase we don't restructure:

- Balance changes come with a before and after `tools/balance.js` run, saved in `docs/balance/`.
- `docs/decisions.md` lists what the user decided or rejected, with the date and their words. Read it before proposing anything.
- The user judges fun and feel by playing; reports never do.
- Desktop-only behavior goes behind `isDesktop()`. Mobile behavior stays unchanged unless the user asks.

## Review

- Mobile and touch paths must behave exactly as before unless the slice says otherwise.
- The AI commander must still play a full run headless.

## Commits

- Plain conventional commits, no trailers. Rebuild `index.html` in the same commit as the `src/` change.
