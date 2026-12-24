# Decisions, phases 1 to 4

Settled setup and planning calls moved from [decisions.md](../decisions.md).

- 2026-12-05 [USER] Where the work lives: "Public fork, push there."
- 2026-12-05 [USER] Base: "Build on PR #3" (level 4 paths, `tools/balance.js`, late retune, iOS app).
- 2026-12-05 [USER] Next phase, pinned: "This fork should use my vite repo standard in ~/.claude. Pages should use Github pages ci etc... fix linting and formating. Plus we need tests. I know it's a big task, so pin it for later"
- 2026-12-05 [USER] Pinned phase answers. Modules: "They should become typescript files." Built `index.html`: "follow the template". Android and iOS CI: "figure it out". Upstream tracking: "no, it's my version of the game now".
- 2026-12-05 [USER] Phase 2 order: "Gameplay first". The Vite/TypeScript repo standard stays pinned for after.
- 2026-12-05 [USER] Phase 3 (repo standard) coverage: "95% on logic only". Thresholds stay 95%; coverage counts game logic files. Render, audio and UI drawing files are excluded and checked by the `tools/check-*.js` browser scripts.
- 2026-12-05 [USER] Phase 3 build: "Single-file Vite build". `vite-plugin-singlefile` makes one `dist/index.html`; Pages, Android and iOS CI build it. Built `index.html` leaves git.
- 2026-12-05 [USER] Phase 3 three.js: "the latest version". Replace the vendored r170 file with npm `three` at the latest release.
- 2026-12-05 [USER] Phase 3 TypeScript: "strict, as the template".
- 2026-12-06 [USER] Slice 4 coverage list: `51-bestiary` only builds enemy meshes: "Drop it (Recommended)". It leaves the 95% coverage list.
- 2026-12-06 [USER] Slice 4 headless AI run: "Balance gate (Recommended)". The AI run stays in `tools/balance.js 1-8 40`; no Node test boots the game.
- 2026-12-06 [USER] Phase 3 slice 5 look after three r187: "Looks great". Phase 3 exit met.
- 2026-12-06 [USER] Phase 4 cleanup: "Yeah clean up, delete dead code please. I don't have any other game tweaks". Source file names: "Flat, drop numbers (Recommended)"; `src/NN-name.ts` becomes `src/name.ts`.
