# Techniques

One entry per approach tried. Finished tooling and menu entries from phases 1 to 3 are in [archive/techniques-phase-3.md](archive/techniques-phase-3.md).

## Desktop camera drift

- Approach: Fixed frame at (0,0) zoom 1 when `isDesktop()` and not panning; shake off on desktop
- Commit: f6e210c
- Judged by: Claude (check-camera.js, Chrome QA)
- Status: kept
- Result: Matrix steady to 1e-9 during play and boss; touch still follows

## Muddy desktop render

- Approach: Desktop texel floor `max(1, min(dpr, 2))`, maxPix 3.7e6, maxIH 1440, width cap 2600; half blur and dither, grain .02
- Commit: 078f5d8
- Judged by: Claude (screenshot pair, Chrome QA); Greg to judge by playing
- Status: kept
- Result: 1920x1080 renders 1920 wide at 120 fps; touch bit-identical

## Desktop mis-clicks

- Approach: Mouse taps need button 0 on the primary pointer; tap acts only if the pad under pointerup matches pointerdown; a press on a HUD button acts only if released on it; no tap within 120 ms after a pan; pointer capture while panning; steady hover ring
- Commit: dfda71a
- Judged by: Claude (check-input.js, Chrome QA)
- Status: kept
- Result: Right-click, cross-pad release and post-pan taps do nothing; touch unchanged

## Boss arrives as towers max out

- Approach: 7 waves per level, boss on 7; waves 5-6 use the wave-4 roster with growing budget
- Commit: b09fb44
- Judged by: Claude (balance.js, 8 seeds, 200 min)
- Status: kept
- Result: Tower strength at wave 5 meets or beats old boss-time strength on every battlefield; runs reach about the same battlefield

## Bosses too easy with 7 waves

- Approach: Boss hpMul x(1 + .9*clamp(1 - level/8, 0, 1)); a 1.8 factor was tried too
- Commit: b09fb44
- Judged by: Claude (score-balance.js)
- Status: kept (.9)
- Result: Matches old got-through on L0, L2, L3, L9+; L1 and L4 stay easier (0 of 8 vs 3 and 2). 1.8 overshot L0 and caused an L1 defeat

## Late unspent gold

- Approach: Zero wave pay for waves 5-6 from battlefield 5; cap pay at wave 4
- Commit: none
- Judged by: Claude (score-balance.js)
- Status: reverted
- Result: No effect: kill bounties cause the pile. Gold sink parked

## New-enemy weight on waves 4-6

- Approach: Limit the 2.2x new-enemy weight to waves 1-4 and the boss
- Commit: none
- Judged by: Claude (balance.js seed 8)
- Status: reverted
- Result: One line flipped seed 8 from wave 93 to wave 11. 8-seed batches are chaotic: judge balance on more seeds or several batches

## Retune to PR #3 (lever 1: waves 5-6)

- Approach: Waves 5-6 budget and hpMul x1.3
- Commit: none
- Judged by: Claude (score-balance.js, seeds 1-24, 200 min)
- Status: reverted
- Result: L0 boss got-through 11 -> 4 of 23, median battlefield 9 -> 10

## Retune to PR #3 (lever 1: waves 5-6)

- Approach: Waves 5-6 hpMul x1.6, budget unchanged
- Commit: none
- Judged by: Claude (score-balance.js, seeds 1-24)
- Status: reverted
- Result: L0 boss through 18, L5 share 92% -> 86%, median 11. No gain; waves 5-6 stay unchanged

## Retune to PR #3 (lever 2: boss curve)

- Approach: Boss factor 1 + 1.4*clamp(1 - L/8), then adding 1.2*L*clamp(1 - L/3), then 1.4*L*clamp(1 - L/4.5)
- Commit: none
- Judged by: Claude (score-balance.js, seeds 1-24)
- Status: reverted
- Result: L0 through 20 of 24 (too high), L1 6, L2 12 (too high), 4 early defeats. Leaks react steeply: L1 needs about +1.1 on the factor, L2 at most about +0.9

## Retune to PR #3 (lever 2: boss curve)

- Approach: Boss factor 1 + .9*clamp(1 - L/8) + 1.2*clamp(L,0,1)*clamp(1.15 - .25*L, 0, 1)
- Commit: 4529ed3
- Judged by: Claude (score-balance.js, seeds 1-24)
- Status: kept
- Result: Boss got-through L0-L4 11, 11, 4, 0, 0 of about 23 vs reference 12, 13, 2, 0, 2: all within 2

## Retune to PR #3 (lever 3: later growth)

- Approach: Level term of hpMul: .03*max(0, L-8)^2 -> .04*max(0, L-4)^2, then .05
- Commit: none
- Judged by: Claude (score-balance.js, seeds 1-24, then held-out 25-48)
- Status: reverted
- Result: Passed on the seeds it was tuned on (median 7 vs 6), but on 48 seeds the median fell to 6 vs PR #3's 9.5 and boards reaching L9+ fell from 50 to 2. Overfit to chaos

## Judging balance on 24 seeds

- Approach: Tune on seeds 1-24, then check held-out seeds 25-48
- Commit: 4529ed3
- Judged by: Claude
- Status: kept
- Result: PR #3's own median battlefield is 6 on seeds 1-24 and 10 on seeds 25-48. Judge on 48 seeds and check held-out seeds

## Stronger AI commander (lever a: focus upgrades)

- Approach: AI upgrade score x (1 + t.recent/max recent * t.lvl * .6), so busy upgraded towers reach max before spreading
- Commit: none
- Judged by: Claude (score-bot.js, seeds 1-48)
- Status: reverted
- Result: Seeds 1-48: median 9 -> 10, lives lost L0-L4 (fatal board counts 20) 24.23 -> 20.67 per seed (focus-48.txt). Held-out 49-72: median 10 -> 9, lives 22.17 -> 24.08 (fail, focus-49-72.txt); the gain is not shown to be real

## Stronger AI commander (lever b: path pick)

- Approach: aiPath mix adds .5 per live monster of each category on the board
- Commit: none
- Judged by: Claude (score-bot.js, seeds 1-48)
- Status: reverted
- Result: Vs lever a: median 10 -> 10.5, lives 16.50 -> 16.42 (older scorer; run not saved, unverified). Within noise, no gain

## Stronger AI commander (lever c: placement)

- Approach: Pad score need*(.3+cov*.9), times 1+(.5-min(.5,rel))*.5 for the first half of the road
- Commit: none
- Judged by: Claude (score-bot.js, seeds 1-48)
- Status: reverted
- Result: Vs lever a: median 10 -> 11 but lives lost 16.50 -> 17.19 (fail; older scorer, run not saved, unverified). Two levers in a row without gain; lever d not tried (stop-loss)

## Late unspent gold (gold sink)

- Approach: Upgrade and path costs x(1 + .35*max(0, L-3)), rounded to 5; build cost unchanged; AI scores by the unscaled cost. K sized from the old-bot baseline: all 11 towers maxed by wave 6 from L5, 1,100-10,000 unspent before the boss
- Commit: 10c8c6b
- Judged by: Claude (gold-by-level.js, score-bot.js, seeds 1-48 and 49-72, 200 min); Greg to judge by playing
- Status: kept
- Result: Seeds 1-48: pre-boss gold L5 933 -> 418, maxed share L4 .82 -> .27, L5 1.00 -> .18; median defeat battlefield 9 -> 5 (49-72: 10 -> 5). Boards clearing L6 fell from 31 to 2 of 48: a wall at L6, inside the 4-6 target (cost35-48.txt, cost35-49-72.txt). The AI scores upgrades by base cost and never shifts toward builds as prices rise, so it is weaker than a player who adapts; the wall is partly the bot

## Start and cleared screen music

- Approach: Look-ahead scheduler (Chris Wilson, "A Tale of Two Clocks"): each frame schedules the notes due in the next 0.25 s against `ctx.currentTime`. Pure sequencer and songs in `src/screen-music.ts`; voices in `src/audio.ts` on their own gain bus that fades to 0 in 1.2 s and is then disconnected. Fire crackle bed on the same bus: pops scheduled as a Poisson process (mean gap 0.12 s, in bursts 0.5 to 1.5 s long every 1 to 3 s; cleared 1.6x denser) from `crackleEvents`, each a 5 to 25 ms high-passed noise burst, rare snaps add a 40 ms low thump, plus a very quiet pink-noise furnace hiss (Roads, "The Computer Music Tutorial", crackle as sparse random impulses)
- Judged by: Claude (scheduler tests, gain numbers); Greg to listen
- Status: trial
- Result: Context 'running' after the first gesture, bus gain 1, then 0 within 1.3 s of Start. Start screen music cannot begin before a gesture (browser autoplay rule), and does not start when the first gesture is Start (only the sting plays)

## Splitting the giant functions

- Approach: Move code into module functions one file at a time, passing state as typed objects and keeping the order of random calls; `max-lines-per-function` at 150 for `src/`. After each file, run balance seeds 1-8 against the baseline and `tools/compare-frames.ts`, which fakes the clocks and `Math.random` in the page and allows 0 differing pixels
- Commit: 7ba0ca4
- Judged by: Claude (balance gate, frame compare)
- Status: kept
- Result: Every file matched. The frame compare failed on a one-step color change and on reordered random calls. It misses `yield` changes in the board build, so those were compared by reading

## Showing the next wave before it starts

- Approach: Build the next queue right after `endWave()`, keep it in `G.next`, and let `startWave` take that same queue, so the preview reads the real wave. This moves the queue's `rnd()` calls ahead of the gap, so seeded runs change and `docs/balance/preview-1-8.txt` replaces `pre-vite-1-8.txt` as the regression gate
- Commit: 3c7feb7
- Judged by: Claude (72 seeds before and after, permutation test)
- Status: kept
- Result: Mean waves reached 36.3 to 36.9 on seeds 1-48 (p=0.77) and 34.7 to 35.3 on 49-72 (p=0.85). Boss through on battlefield 3 went 9/43 to 2/42, then 3/19 to 6/22 on the held-out seeds: noise. Defeats by wave 21 went 5 to 6, then 5 to 2 on the held-out seeds. Runs are in `docs/balance/preview-*.txt`

## Stopping the cave when the boss dies

- Approach: In `updateWaves`, a boss wave counts as beaten once a boss has `dying > 0`; then the queue is emptied and reinforcements stop. "No living boss" is the wrong test: it is also true before the boss comes out and after it reaches the beacon
- Commit: 6b577a1
- Judged by: `tools/check-boss-wave.ts`; Claude (72 seeds before and after, sign-flip test)
- Status: kept
- Result: Mean battlefield reached 5.62 to 5.92 on seeds 1-48 (median 6 both, p=0.15) and 5.46 to 5.92 on 49-72 (median 5 to 6, p=0.23): no clear change in difficulty. Defeats on battlefields 1-2 went 4 to 5, then 1 to 0 on the held-out seeds. The runs before are `docs/balance/preview-after-*.txt`, which `main` at defcb6b still matches seed for seed; the runs after are `docs/balance/boss-stop-after-*.txt`. `boss-stop-1-8.txt` replaces `preview-1-8.txt` as the regression gate

## Boss rewards: how strong each one is

- Approach: First guess: 10% off prices, +10% damage and speed, +6% range, +60 gold, +4 lives, +12% bounty, and no change to monsters
- Commit: c1badeb
- Judged by: Claude (48 seeds per mode)
- Status: rejected
- Result: The AI commander's median defeat went from battlefield 6 to 11. Damage or speed alone reached 12, while range and lives alone reached 7, so two rewards beat the rest. Runs are `docs/balance/rewards-before-*.txt`

## Boss rewards: monsters that keep up

- Approach: `foeHealth` in `src/rewards.ts` multiplies the health of each wave's monsters and boss by 1 + K for each reward owned, not the opening monsters or boss wave reinforcements. Tried K 0.08 and 0.12 with range 0.1 and startLives 7
- Commit: 327363e
- Judged by: Claude (46 seeds)
- Status: rejected
- Result: AI median 6 at K 0.08 and 5 at K 0.12, with 20% of runs lost on battlefields 1-3 at K 0.12

## Boss rewards: monsters that keep up

- Approach: K 0.1 with towerCost 0.1, upgradeCost 0.08, damage 0.06, range 0.15, speed 0.06, startGold 80, startLives 6, bounty 0.12
- Commit: 327363e
- Judged by: Claude (48 seeds per mode, then 24 held-out seeds)
- Status: rejected
- Result: Median 5 for the AI, for random picks and for each reward alone (means 4.52 to 5.25), so none dominates. Held-out seeds 49-72: AI median 5. The AI loses about one battlefield earlier than with rewards off (mean 4.71 against 5.92). A smaller K moves it later. Table in `docs/balance/rewards-summary.md` at commit 672ed6d. Rejected: runs got shorter, every mode's mean under no rewards (5.92).

## Boss rewards: cards that always help

- Approach: K 0.04 with towerCost 0.1, upgradeCost 0.1, damage 0.05, range 0.25, speed 0.05, startGold 80, startLives 6, bounty 0.12. Changed the range amount (0.15, 0.2, 0.25) and the upgrade price cut (0.08, 0.1, 0.12) one at a time
- Commit: b31eaae
- Judged by: Claude (48 seeds per mode, then 24 held-out seeds)
- Status: kept; feel waits for a playtest
- Result: Every mode's mean beats no rewards (5.92), but only towerCost and upgradeCost by about 2 standard errors. AI median 7, past the 4-6 target by the user's choice. A later fix stopped the AI counting range rewards on guard post pads (range alone 5.94 to 6.25). Before it, range 0.15 and 0.2 averaged 5.73 and 5.79. upgradeCost 0.08 averaged 5.54; 0.12 (7.13) was too strong. Table in `docs/balance/rewards-summary.md`

## Monsters that attack towers

- Approach: Jam rules in the pure module `src/jam.ts`: one tower warned or jammed at a time, never the same tower twice in a row, each monster tries once. A jam reuses the tower `stun` with an ember marker. The rules never call `rnd()`, so battlefields 1 and 2 stay identical
- Commit: 82ccaa3
- Judged by: `tools/check-jam.ts`; Claude (72 seeds before and after with `REWARDS=ai`, `tools/jam-summary.ts`); Greg to judge the feel by playing
- Status: kept; feel waits for a playtest
- Result: AI median and mean defeat went from 7 and 6.38 to 7 and 6.92 on seeds 1-48, and from 7 and 6.29 to 7 and 6.33 on seeds 49-72. The first two battlefields match line for line. Jams per board are about 7 on battlefield 3, 17 on battlefield 4 and 10 to 12 on battlefields 5 to 7. Most warnings land because the AI does not react. The first look reused the stun's spark rates and was invisible in stills, so the jam now has its own stronger glow and spark rates. Before runs are `rewards-ai-48.txt` and `rewards-ai-49-72.txt`, after runs `jam-after-*.txt`. `jam-1-8.txt` replaces `boss-stop-1-8.txt` as the regression gate. If battlefield 4 feels constant, a minimum gap between jams is the untried lever

## Short upright initials form

- Approach: More phone tiers in `entryPlan`: move PLAY AGAIN to the bottom, tighten the letter gaps, drop the result and waves lines, then shrink GAME OVER, letters, buttons and margins. Letters close up under 270 units, room for two message lines is kept under 312 (the 429 reply wraps there, a blocked name under 268), and under 342 its side margins shrink
- Commit: 68581ef, 3fa0bc4
- Judged by: Claude (`check-leaderboard.ts`, `check-share.ts`, frame compare)
- Status: kept
- Result: Both checks print `ok`. A layout unit is `round(dpr)/dpr` CSS px, so tiers 0 to 4 still overlapped at ratio 1.5, 2.5, 2.625 and with safe insets; tier 5 fits them. At 360 wide and ratio 3, SAVE to PLAY AGAIN is 58 px at 480 high and 13 px at 435. 360x520, 390x844, 600x480 and 375x667 match the old pixels
