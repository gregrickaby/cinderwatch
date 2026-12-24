# Techniques, phases 1 to 3

Finished entries moved from [techniques.md](../techniques.md).

## Show upgrade level

- Approach: "Lv N/4" in the tower menu plus an always-on N/4 badge and stars over each tower
- Commit: 1f6b1dc, 8921664
- Judged by: Greg (playtest)
- Status: badge and stars reverted, menu text kept
- Result: "why are the 1/4 above the things BEFORE i hover???" Picked from a text option; a screenshot mock first would have caught it

## Upgrade-ready cue

- Approach: Designer sheet with 3 options; picked A, a 7x5 amber chevron from the menu upgrade icon, 2.4 s brighten-and-lift, next level only, hidden once the tower is clicked
- Commit: 8783775
- Judged by: Greg (designer sheet, playtest)
- Status: kept
- Result: "This is so much fun, looks amazing"

## Prove a no-logic refactor changed nothing

- Approach: Seeded headless AI run `V=1 B=1 node tools/balance.js 1-8 40` must match `docs/balance/pre-vite-1-8.txt` byte for byte after every slice
- Commit: 4c51e9c-dc7fc9a
- Judged by: Claude (cmp)
- Status: kept
- Result: Matched after all 5 phase 3 slices; runs repeat exactly

## Type a JS game without changing it

- Approach: Type-only edits (interfaces, `declare` fields, `!`, `as`); built `dist/index.html` sha256 must not change; guards and `?? default` banned
- Commit: 55fa1f7
- Judged by: Claude (sha256)
- Status: kept
- Result: Hash unchanged from extraction to strict typecheck clean

## 95% coverage on logic mixed with meshes

- Approach: Split pure logic (waves, economy, combat) into its own modules instead of mocking three; coverage lists logic files only
- Commit: 03b23b1, e5a3886
- Judged by: Claude (vitest coverage)
- Status: kept
- Result: 115 tests, 99% statements, 100% lines; gate still matched

## Upgrade three r170 to r187

- Approach: Bump only, fix types; compare before/after shots against run-to-run noise (MAE); isolate the shadowed beacon by zeroing other lights, r170 built in a worktree
- Commit: dc7fc9a
- Judged by: Claude (MAE, crops); Greg played: "Looks great"
- Status: kept
- Result: Diff below noise; point-shadow bias semantics changed but the beacon-only render matched

## Browser checks and balance without a build

- Approach: Each script starts a Vite dev server on port 0 with `hmr: false` and `watch: null`; `npm run qa` runs the nine checks on one server
- Commit: a689758
- Judged by: Claude (byte-identical balance gate, nine `ok` checks)
- Status: kept
- Result: Gate matched `pre-vite-1-8.txt`; checks pass on a cold cache; run one `qa` at a time, because two runs can pick the same Chrome debugging port and hang (seen once)

## Browser scripts sharing a Chrome

- Approach: `tools/chrome.ts` starts Chrome with `--remote-debugging-port=0`, reads the port from `DevToolsActivePort`, and rejects waiting commands when the socket closes or Chrome exits
- Commit: 0603b8d
- Judged by: Claude
- Status: kept
- Result: Two `npm run qa camera` runs started together both print `ok`; a check fails 240 ms after its Chrome is killed; balance gate matched `pre-vite-1-8.txt`
