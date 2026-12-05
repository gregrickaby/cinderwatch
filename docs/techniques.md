# Techniques

One row per approach tried.

| Case | Approach | Commit | Judged by | Status | Result |
| --- | --- | --- | --- | --- | --- |
| Desktop camera drift | Fixed frame at (0,0) zoom 1 when `isDesktop()` and not panning; shake off on desktop | f6e210c | Claude (check-camera.js, Chrome QA) | kept | Matrix steady to 1e-9 during play and boss; touch still follows |
| Muddy desktop render | Desktop texel floor `max(1, min(dpr, 2))`, maxPix 3.7e6, maxIH 1440, width cap 2600; half blur and dither, grain .02 | 078f5d8 | Claude (screenshot pair, Chrome QA); Greg to judge by playing | kept | 1920x1080 renders 1920 wide at 120 fps; touch bit-identical |
| Desktop mis-clicks | Mouse taps need button 0 on the primary pointer; tap acts only if the pad under pointerup matches pointerdown; a press on a HUD button acts only if released on it; no tap within 120 ms after a pan; pointer capture while panning; steady hover ring | this slice | Claude (check-input.js, Chrome QA) | kept | Right-click, cross-pad release and post-pan taps do nothing; touch unchanged |
| Boss arrives as towers max out | 7 waves per level, boss on 7; waves 5-6 use the wave-4 roster with growing budget | this slice | Claude (balance.js, 8 seeds, 200 min) | kept | Tower strength at wave 5 meets or beats old boss-time strength on every battlefield; runs reach about the same battlefield |
| Bosses too easy with 7 waves | Boss hpMul x(1 + .9*clamp(1 - level/8, 0, 1)); a 1.8 factor was tried too | this slice | Claude (score-balance.js) | kept (.9) | Matches old got-through on L0, L2, L3, L9+; L1 and L4 stay easier (0 of 8 vs 3 and 2). 1.8 overshot L0 and caused an L1 defeat |
| Late unspent gold | Zero wave pay for waves 5-6 from battlefield 5; cap pay at wave 4 | none | Claude (score-balance.js) | reverted | No effect: kill bounties cause the pile. Gold sink parked |
| New-enemy weight on waves 4-6 | Limit the 2.2x new-enemy weight to waves 1-4 and the boss | none | Claude (balance.js seed 8) | reverted | One line flipped seed 8 from wave 93 to wave 11. 8-seed batches are chaotic: judge balance on more seeds or several batches |
