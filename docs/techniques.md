# Techniques

One row per approach tried.

| Case | Approach | Commit | Judged by | Status | Result |
| --- | --- | --- | --- | --- | --- |
| Desktop camera drift | Fixed frame at (0,0) zoom 1 when `isDesktop()` and not panning; shake off on desktop | f6e210c | Claude (check-camera.js, Chrome QA) | kept | Matrix steady to 1e-9 during play and boss; touch still follows |
| Muddy desktop render | Desktop texel floor `max(1, min(dpr, 2))`, maxPix 3.7e6, maxIH 1440, width cap 2600; half blur and dither, grain .02 | 078f5d8 | Claude (screenshot pair, Chrome QA); Greg to judge by playing | kept | 1920x1080 renders 1920 wide at 120 fps; touch bit-identical |
| Desktop mis-clicks | Mouse taps need button 0 on the primary pointer; tap acts only if the pad under pointerup matches pointerdown; a press on a HUD button acts only if released on it; no tap within 120 ms after a pan; pointer capture while panning; steady hover ring | dfda71a | Claude (check-input.js, Chrome QA) | kept | Right-click, cross-pad release and post-pan taps do nothing; touch unchanged |
| Boss arrives as towers max out | 7 waves per level, boss on 7; waves 5-6 use the wave-4 roster with growing budget | b09fb44 | Claude (balance.js, 8 seeds, 200 min) | kept | Tower strength at wave 5 meets or beats old boss-time strength on every battlefield; runs reach about the same battlefield |
| Bosses too easy with 7 waves | Boss hpMul x(1 + .9*clamp(1 - level/8, 0, 1)); a 1.8 factor was tried too | b09fb44 | Claude (score-balance.js) | kept (.9) | Matches old got-through on L0, L2, L3, L9+; L1 and L4 stay easier (0 of 8 vs 3 and 2). 1.8 overshot L0 and caused an L1 defeat |
| Late unspent gold | Zero wave pay for waves 5-6 from battlefield 5; cap pay at wave 4 | none | Claude (score-balance.js) | reverted | No effect: kill bounties cause the pile. Gold sink parked |
| New-enemy weight on waves 4-6 | Limit the 2.2x new-enemy weight to waves 1-4 and the boss | none | Claude (balance.js seed 8) | reverted | One line flipped seed 8 from wave 93 to wave 11. 8-seed batches are chaotic: judge balance on more seeds or several batches |
| Retune to PR #3 (lever 1: waves 5-6) | Waves 5-6 budget and hpMul x1.3 | none | Claude (score-balance.js, seeds 1-24, 200 min) | reverted | L0 boss got-through 11 -> 4 of 23, median battlefield 9 -> 10 |
| Retune to PR #3 (lever 1: waves 5-6) | Waves 5-6 hpMul x1.6, budget unchanged | none | Claude (score-balance.js, seeds 1-24) | reverted | L0 boss through 18, L5 share 92% -> 86%, median 11. No gain; waves 5-6 stay unchanged |
| Retune to PR #3 (lever 2: boss curve) | Boss factor 1 + 1.4*clamp(1 - L/8), then adding 1.2*L*clamp(1 - L/3), then 1.4*L*clamp(1 - L/4.5) | none | Claude (score-balance.js, seeds 1-24) | reverted | L0 through 20 of 24 (too high), L1 6, L2 12 (too high), 4 early defeats. Leaks react steeply: L1 needs about +1.1 on the factor, L2 at most about +0.9 |
| Retune to PR #3 (lever 2: boss curve) | Boss factor 1 + .9*clamp(1 - L/8) + 1.2*clamp(L,0,1)*clamp(1.15 - .25*L, 0, 1) | Slice 5 | Claude (score-balance.js, seeds 1-24) | kept | Boss got-through L0-L4 11, 11, 4, 0, 0 of about 23 vs reference 12, 13, 2, 0, 2: all within 2 |
| Retune to PR #3 (lever 3: later growth) | Level term of hpMul: .03*max(0, L-8)^2 -> .04*max(0, L-4)^2, then .05 | none | Claude (score-balance.js, seeds 1-24, then held-out 25-48) | reverted | Passed on the seeds it was tuned on (median 7 vs 6), but on 48 seeds the median fell to 6 vs PR #3's 9.5 and boards reaching L9+ fell from 50 to 2. Overfit to chaos |
| Judging balance on 24 seeds | Tune on seeds 1-24, then check held-out seeds 25-48 | Slice 5 | Claude | kept | PR #3's own median battlefield is 6 on seeds 1-24 and 10 on seeds 25-48. Judge on 48 seeds and check held-out seeds |
