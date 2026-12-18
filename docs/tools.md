# Tools

Most scripts in `tools/` drive headless Chrome and load `dist/index.html`, so run `npm run build` first. Set `CHROME` if Chrome is not in the default macOS location, and `FFMPEG` if `ffmpeg` is not on your path.

## Checks

Each `tools/check-*.ts` script prints `ok` or what failed. `check-dist.ts` reads the built file without Chrome. `check-leaderboard.ts` and `check-share.ts` need `npm run dev` running instead of a build.

## Play and screenshot

```bash
node tools/cdp.ts "seed=4&ff=30" wait:2000 shot:battle eval:"__cw.G.lives"
```

`cdp.ts` runs the game in real time and accepts `wait`, `shot`, `eval`, `click`, `move` and `key` steps. Screenshots go to `tools/shots/`. `PAGE=http://localhost:5173/` loads a running page instead of the built file. With `MOBILE=1` (and `DPR=3` for a phone's pixel density) it emulates a touch screen of the given size and also accepts `tap`, `drag`, `pinch`, `rotate` and `safe` steps:

```bash
MOBILE=1 DPR=3 node tools/cdp.ts "seed=4" 390,844 wait:2000 tap:195,500 shot:phone rotate:844,390 shot:phone-wide
```

## README screenshots

```bash
URL=http://localhost:5173/ node tools/shots.ts
```

`shots.ts` writes `media/screenshot.jpg`, `biomes.jpg`, `game-over.jpg` and `leaderboard.jpg`. It needs `npm run dev` running, Chrome (`CHROME`) and ImageMagick (`MAGICK`, default `magick`). `QUALITY` sets the JPEG quality (default 88) and `BATTLE` the URL flags of the battle shot. The leaderboard fetch is stubbed in the page with made-up scores, so nothing reaches the live API.

## Record video

```bash
node tools/record.ts scan 4 200
node tools/record.ts capture 4 5130-5490,9870-10230 out.mp4
```

`record.ts` steps the game at a fixed 1/60 s, so a seed always replays the same way. `scan` logs what happens when, `stills` saves frames, and `capture` writes a video of the given frame ranges with the game's own audio.

## Balance runs

```bash
node tools/balance.ts 1-8 90
node tools/balance.ts 1-8 60 level=5
```

`balance.ts` lets the AI commander play each seed, without drawing, until its first defeat or the time limit in game minutes. It reports:

- the wave each seed reached
- the damage each tower deals at level 3 and on each level 4 path
- for every battlefield, the lives lost to regular waves and to the boss, the unspent gold, and the share of towers at level 3 or higher

`B=1` adds a line per battlefield and `V=1` a line per wave. `FILE=other.html` tests another build, and `LCAP=14` splits the later battlefields further. `score-balance.ts baseline.txt run.txt` compares two runs battlefield by battlefield.

On Linux it uses software WebGL, so Chrome for Testing's `chrome-headless-shell` works as `CHROME`.

With a fixed seed the game starts in Ashen Pass, so `level=5` and `level=10` keep each battlefield in its usual land with its usual boss. Other values pair them differently from a real run.

## URL flags

Add them after `#`, as in `dist/index.html#seed=4&fps=1`.

| Flag               | Effect                                                                         |
| ------------------ | ------------------------------------------------------------------------------ |
| `seed=N`           | Fix the battlefield and the run (starts in Ashen Pass)                         |
| `biome=NAME`       | Start in `ashen`, `frost`, `fen`, `ember` or `dunes`                           |
| `level=N`, `k=N`   | Start at a later battlefield or wave; `k=6` starts with the boss wave next     |
| `ff=S`             | Fast-forward S seconds before the first frame                                  |
| `fps=1`            | Show frame rate and draw calls                                                 |
| `nodof=1`          | Turn off the tilt-shift blur                                                   |
| `noscale=1`        | Turn off automatic resolution scaling                                          |
| `noopt=1`          | Refresh every shadow map every frame and blur every pixel, for comparing speed |
| `desk=1`, `desk=0` | Force the desktop look and steady camera, or the touch look and follow camera  |
| `manual=1`         | Do not start the loop (used by `record.ts`)                                    |
| `vs=ABC-12`        | Show a challenge: initials and a wave from 1 to 500. Bad values are ignored    |
