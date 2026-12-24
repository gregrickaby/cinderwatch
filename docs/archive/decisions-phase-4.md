# Decisions, phases 1 to 4

Settled setup and planning calls moved from [decisions.md](../decisions.md).

- 2026-12-05 [USER] Where the work lives: "Public fork, push there."
- 2026-12-05 [USER] Base: "Build on PR #3" (level 4 paths, `tools/balance.js`, late retune, iOS app).
- 2026-12-05 [USER] Next phase, pinned: "This fork should use my vite repo standard in ~/.claude. Pages should use Github pages ci etc... fix linting and formating. Plus we need tests. I know it's a big task, so pin it for later"
- 2026-12-05 [USER] Pinned phase answers. Modules: "They should become typescript files." Built `index.html`: "follow the template". Android and iOS CI: "figure it out". Upstream tracking: "no, it's my version of the game now".
- 2026-12-05 [USER] The zero wave 5-6 pay from battlefield 5 on had no effect on the late gold pile (kill bounties cause it): "Revert the cut, park a gold sink".
- 2026-12-05 [PROPOSED] Boss health: keep the smooth curve hpMul x(1 + .9*clamp(1 - level/8, 0, 1)) rather than per-battlefield constants fit to 8 seeds.
- 2026-12-05 [USER] Playtest: "too much money piles up, the game got a little bit boring i was able to max out 4 things and never lost." The late gold sink moves up from the backlog, and difficulty for a human player is too low.
- 2026-12-05 [USER] Next phase answers: got to "level 5?" without losing; "late upgrades should cost more"; show the upgrade level, "each item should read 1/4 or whatever"; a stronger balance bot: "sure".
- 2026-12-05 [USER] Phase 2 order: "Gameplay first". The Vite/TypeScript repo standard stays pinned for after.
- 2026-12-05 [USER] Difficulty: "Bot first, then tune". Build the stronger bot, measure where it loses, then tune so a good player loses around battlefield 4-6.
- 2026-12-05 [USER] Stronger bot missed (focus upgrades: seeds 1-48 median 9 -> 10, held-out 49-72 10 -> 9; stop-loss spent): "Keep old bot, move on". The AI commander is unchanged; the cost curve and difficulty are sized from the old bot (`wpl7-48.txt` plus `bot1-49-72.txt`), and Greg judges by playing.
- 2026-12-05 [USER] Phase 3 (repo standard) coverage: "95% on logic only". Thresholds stay 95%; coverage counts game logic files. Render, audio and UI drawing files are excluded and checked by the `tools/check-*.js` browser scripts.
- 2026-12-05 [USER] Phase 3 build: "Single-file Vite build". `vite-plugin-singlefile` makes one `dist/index.html`; Pages, Android and iOS CI build it. Built `index.html` leaves git.
- 2026-12-05 [USER] Phase 3 three.js: "the latest version". Replace the vendored r170 file with npm `three` at the latest release.
- 2026-12-05 [USER] Phase 3 TypeScript: "strict, as the template".
- 2026-12-06 [USER] Slice 4 coverage list: `51-bestiary` only builds enemy meshes: "Drop it (Recommended)". It leaves the 95% coverage list.
- 2026-12-06 [USER] Slice 4 headless AI run: "Balance gate (Recommended)". The AI run stays in `tools/balance.js 1-8 40`; no Node test boots the game.
- 2026-12-06 [USER] Phase 3 slice 5 look after three r187: "Looks great". Phase 3 exit met.
- 2026-12-06 [USER] Phase 4 cleanup: "Yeah clean up, delete dead code please. I don't have any other game tweaks". Source file names: "Flat, drop numbers (Recommended)"; `src/NN-name.ts` becomes `src/name.ts`.
