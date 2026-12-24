# Boss reward tuning

Each run is the AI commander playing until its first defeat, with a 200-minute cap. The numbers are the battlefield where it lost. A reward name means that reward is taken after every battlefield.

## Seeds 1-48

| Mode | Before: median | mean | lost on 1-3 | past 8 | After: median | mean | lost on 1-3 | past 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | 6 | 5.92 | 10% | 0% | 6 | 5.92 | 10% | 0% |
| ai | 11 | 10.58 | 0% | 85% | 7 | 6.38 | 6% | 4% |
| random | 9 | 8.25 | 8% | 54% | 7 | 6.40 | 10% | 4% |
| towerCost | 8 | 7.65 | 2% | 15% | 7 | 6.38 | 6% | 0% |
| upgradeCost | 9 | 8.60 | 4% | 52% | 7 | 6.29 | 6% | 2% |
| damage | 12 | 11.44 | 0% | 98% | 6.5 | 6.04 | 6% | 0% |
| range | 7 | 6.35 | 8% | 0% | 6 | 6.25 | 0% | 0% |
| speed | 12 | 11.21 | 0% | 94% | 6 | 5.96 | 8% | 2% |
| startGold | 8 | 7.42 | 2% | 10% | 7 | 6.40 | 6% | 0% |
| startLives | 7 | 6.65 | 10% | 10% | 6 | 6.10 | 4% | 0% |
| bounty | 8 | 8.10 | 4% | 46% | 6 | 5.96 | 13% | 0% |

## Held-out seeds 49-72

These seeds were not used for tuning.

| Mode | Median | Mean | Lost on 1-3 | Past 8 |
| --- | --- | --- | --- | --- |
| none | 6 | 5.92 | 8% | 0% |
| ai | 7 | 6.29 | 8% | 0% |

## Final values

AMOUNT: towerCost: 0.1, upgradeCost: 0.1, damage: 0.05, range: 0.25, speed: 0.05, startGold: 80, startLives: 6, bounty: 0.12.

K is 0.04: the health of each wave's monsters and boss is multiplied by 1 + K for each reward owned. The opening monsters and the reinforcements in the boss wave don't get it.

## Gain over no rewards

The mean difference in defeat battlefield against `none`, paired by seed, on seeds 1-48.

| Mode | Gain | Standard error | Gain / error |
| --- | --- | --- | --- |
| ai | +0.46 | 0.28 | 1.6 |
| random | +0.48 | 0.31 | 1.5 |
| towerCost | +0.46 | 0.24 | 1.9 |
| upgradeCost | +0.38 | 0.19 | 2.0 |
| damage | +0.12 | 0.24 | 0.5 |
| range | +0.33 | 0.22 | 1.5 |
| speed | +0.04 | 0.28 | 0.1 |
| startGold | +0.48 | 0.32 | 1.5 |
| startLives | +0.19 | 0.22 | 0.8 |
| bounty | +0.04 | 0.24 | 0.2 |

Every mode's mean is above no rewards (5.92), but only towerCost and upgradeCost reach about 2 standard errors, and with ten modes compared even those are weak evidence. The other gains could be luck. No single reward was run on held-out seeds; only `ai` was, where its mean gain on 24 seeds is +0.38 with a standard error of 0.23.

The AI commander's median defeat is on battlefield 7, past the target of 4-6. That is the user's choice, so that no reward weakens the player.

## Rejected

The trial means below (5.73, 5.79, 5.54 and 7.13) come from runs that weren't kept. The range trials also ran before the AI stopped counting the range reward when it scores guard post pads, so they don't compare directly with the table above.

- K 0.1: the AI's median was 5 and its mean 4.71, and each reward alone averaged 4.52 to 5.25, so rewards made runs shorter.
- Range 0.15 and 0.2 at K 0.04: range alone averaged 5.73 and 5.79, below no rewards.
- upgradeCost 0.08 at K 0.04: averaged 5.54 alone.
- upgradeCost 0.12 at K 0.04: averaged 7.13 alone, too strong.
