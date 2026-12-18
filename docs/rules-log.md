# Rules log

One row per rule added to `AGENTS.md` because of a mistake or a correction. `retro` checks each row.

| Rule                                                                                                                       | File               | Scope                             | Added      | Incident                                                                                                                                                         | Status | Last checked | Notes |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------ | ----- |
| Read the baseline and find the driving variable before setting a balance target or choosing a lever                        | `AGENTS.md` Checks | Balance targets and tuning levers | 2026-12-05 | Phase 1: "half the towers maxed by wave 5" was set before the baseline showed 0%; "cut late pay" proposed when kill bounties caused the gold pile. Greg approved | kept   | 2026-12-06   |       |
| Pages `deploy-pages` 'try again later': start a fresh run with `gh workflow run Pages --ref main`, not a failed-only rerun | `AGENTS.md` Checks | Pages deploy failures             | 2026-12-06 | Phase 3 retro: e5a3886 and dc7fc9a; a failed-only rerun failed on a duplicate artifact. Greg: "Yes"                                                              | trial  | 2026-12-06   |       |

## Game UI on the HUD canvas

- Rule: New UI is drawn on the HUD canvas with PX and plate(); QA compares a screenshot with an existing HUD plate.
- Where: AGENTS.md ## Review. Scope: repo
- Added 2026-12-18. Status: trial. Last checked: never. Evidence: none yet.
- Incident: Leaderboard shipped as DOM with a system font; QA passed its look without comparing it to the game.

## Release notes cover the full range

- Rule: Release notes cover every player-facing change since the previous release, checked against the git log for that range.
- Where: AGENTS.md ## Commits. Scope: repo
- Added 2026-12-18. Status: trial. Last checked: never. Evidence: none yet.
- Incident: v1.0.0 notes listed none of the changes since the original game, and v1.1.0 notes left out the share buttons and challenge links.
