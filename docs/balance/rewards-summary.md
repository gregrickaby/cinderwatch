# Boss reward tuning

Each run is the AI commander playing until its first defeat, with a 200-minute cap. The numbers are the battlefield where it lost. A reward name means that reward is taken after every battlefield.

## Seeds 1-48

| Mode | Before: median | mean | lost on 1-3 | past 8 | After: median | mean | lost on 1-3 | past 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | 6 | 5.92 | 10% | 0% | 6 | 5.92 | 10% | 0% |
| ai | 11 | 10.58 | 0% | 85% | 5 | 4.71 | 15% | 0% |
| random | 9 | 8.25 | 8% | 54% | 5 | 4.94 | 13% | 0% |
| towerCost | 8 | 7.65 | 2% | 15% | 5 | 4.85 | 17% | 0% |
| upgradeCost | 9 | 8.60 | 4% | 52% | 5 | 4.65 | 19% | 0% |
| damage | 12 | 11.44 | 0% | 98% | 5 | 5.00 | 19% | 0% |
| range | 7 | 6.35 | 8% | 0% | 5 | 4.52 | 15% | 0% |
| speed | 12 | 11.21 | 0% | 94% | 5 | 4.96 | 10% | 0% |
| startGold | 8 | 7.42 | 2% | 10% | 5 | 5.25 | 8% | 0% |
| startLives | 7 | 6.65 | 10% | 10% | 5 | 4.54 | 15% | 0% |
| bounty | 8 | 8.10 | 4% | 46% | 5 | 4.71 | 21% | 0% |

## Held-out seeds 49-72

These seeds were not used for tuning.

| Mode | Median | Mean | Lost on 1-3 | Past 8 |
| --- | --- | --- | --- | --- |
| none | 6 | 5.92 | 8% | 0% |
| ai | 5 | 4.58 | 21% | 0% |

## Final values

AMOUNT: towerCost: 0.1, upgradeCost: 0.08, damage: 0.06, range: 0.15, speed: 0.06, startGold: 80, startLives: 6, bounty: 0.12.

K is 0.1: the health of each wave's monsters and boss is multiplied by 1 + K for each reward owned. The opening monsters and the reinforcements in the boss wave don't get it.
