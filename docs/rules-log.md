# Rules log

One entry per rule added to `AGENTS.md` because of a mistake or a correction. `retro` checks each entry.

## Baseline before a balance target

- Rule: Read the baseline and find the driving variable before setting a balance target or choosing a lever
- Where: `AGENTS.md` Checks. Scope: Balance targets and tuning levers
- Added 2026-12-05. Status: kept. Last checked: 2026-12-24. Evidence: held for the boss rewards, tuned against runs with no rewards, and for tower jams, measured against before runs and left untuned.
- Incident: Phase 1: "half the towers maxed by wave 5" was set before the baseline showed 0%; "cut late pay" proposed when kill bounties caused the gold pile. Greg approved

## Fresh run for a failed Pages deploy

- Rule: Pages `deploy-pages` 'try again later': start a fresh run with `gh workflow run Pages --ref main`, not a failed-only rerun
- Where: `AGENTS.md` Checks. Scope: Pages deploy failures
- Added 2026-12-06. Status: trial. Last checked: 2026-12-24. Evidence: no deploy failed on 2026-12-23 or 2026-12-24.
- Incident: Phase 3 retro: e5a3886 and dc7fc9a; a failed-only rerun failed on a duplicate artifact. Greg: "Yes"

## Game UI on the HUD canvas

- Rule: New UI is drawn on the HUD canvas with PX and plate(); QA compares a screenshot with an existing HUD plate.
- Where: AGENTS.md ## Review. Scope: repo
- Added 2026-12-18. Status: kept. Last checked: 2026-12-24. Evidence: the reward cards, wave preview, Continue button and jam tips are all drawn on the HUD canvas.
- Incident: Leaderboard shipped as DOM with a system font; QA passed its look without comparing it to the game.

## Release notes cover the full range

- Rule: Release notes cover every player-facing change since the previous release, checked against the git log for that range.
- Where: AGENTS.md ## Commits. Scope: repo
- Added 2026-12-18. Status: trial. Last checked: 2026-12-24. Evidence: no release since.
- Incident: v1.0.0 notes listed none of the changes since the original game, and v1.1.0 notes left out the share buttons and challenge links.

## Three balance runs beside other checks

- Rule: Up to 8 balance seeds can run in parallel, or 3 while browser checks or other balance runs are going.
- Where: AGENTS.md ## Checks. Scope: repo
- Added 2026-12-24. Status: trial. Last checked: never. Evidence: none yet.
- Incident: 2026-12-24, issue #47: eight balance runs beside browser checks slowed both, so the runs were cut to three.

## Techniques entries are headings, not table rows

- Rule: docs/techniques.md has one heading per approach, never a table.
- Where: AGENTS.md ## Game rules. Scope: repo
- Added 2026-12-24. Status: trial. Last checked: never. Evidence: none yet.
- Incident: 2026-12-24: padding had grown the table to 1,612 characters a row and about 60 KB, for 18 KB of text.
