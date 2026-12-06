# Decisions

- 2026-12-05 [USER] Where the work lives: "Public fork, push there."
- 2026-12-05 [USER] Base: "Build on PR #3" (level 4 paths, `tools/balance.js`, late retune, iOS app).
- 2026-12-05 [USER] Desktop camera: "Fixed frame, no follow". Mouse devices hold still unless the player drags, scrolls or presses a key. Mobile keeps auto-follow.
- 2026-12-05 [USER] Waves per level: "7 (boss on 7)".
- 2026-12-05 [USER] Next phase, pinned: "This fork should use my vite repo standard in ~/.claude. Pages should use Github pages ci etc... fix linting and formating. Plus we need tests. I know it's a big task, so pin it for later"
- 2026-12-05 [USER] Slice 4 target: "Old boss-time strength by wave 5". Waves 5-6 are fought with at least the towers players had at the boss before; early gold rates stay as they are.
- 2026-12-05 [USER] Pinned phase answers. Modules: "They should become typescript files." Built `index.html`: "follow the template". Android and iOS CI: "figure it out". Upstream tracking: "no, it's my version of the game now".
- 2026-12-05 [USER] 7-wave bosses got easier (got-through L0 50%->13%, L4 29%->0%): "Raise boss health to match".
- 2026-12-05 [USER] Late unspent gold (1,000-7,000 before the boss from battlefield 5 on): "Cut late wave pay now".
- 2026-12-05 [USER] The zero wave 5-6 pay from battlefield 5 on had no effect on the late gold pile (kill bounties cause it): "Revert the cut, park a gold sink".
- 2026-12-05 [PROPOSED] Boss health: keep the smooth curve hpMul x(1 + .9*clamp(1 - level/8, 0, 1)) rather than per-battlefield constants fit to 8 seeds.
- 2026-12-05 [USER, via the approved plan] Waves 5-6 use the old wave-4 roster, but their budget and enemy health keep growing with the wave number (`34 + 25*(k-1)`), so they build toward the boss.
- 2026-12-05 [USER] Seeds 9-24 showed the 7-wave build is easier than PR #3 (median battlefield 9 vs 5.5; battlefield-1 boss through 0 of 16 vs 10 of 16): "Retune now as a new slice".
- 2026-12-05 [PROPOSED] Slice 5 result: keep only the boss health bump on L1-L4 (factor +1.08, +.78, +.48, +.18; none from L5). The late-growth term overfit to seeds 1-24 and was reverted. On 48 seeds vs PR #3: median battlefield 9 vs 9.5; bosses match on L0, L2, L3; L1 is 50% vs 58%; the L4 boss stays easier (0 of 35 vs 8 of 38). `score-balance.js` fails L1 and L4 on these numbers; shipped anyway because the stop-loss was spent, pending Greg's playtest.
- 2026-12-05 [USER] Desktop look (Slice 2): "I love the new look."
- 2026-12-05 [USER] Playtest: "too much money piles up, the game got a little bit boring i was able to max out 4 things and never lost." The late gold sink moves up from the backlog, and difficulty for a human player is too low.
- 2026-12-05 [USER] Next phase answers: got to "level 5?" without losing; "late upgrades should cost more"; show the upgrade level, "each item should read 1/4 or whatever"; a stronger balance bot: "sure".
