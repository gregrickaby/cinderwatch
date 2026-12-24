# Tools

Most scripts in `tools/` drive headless Chrome. Each starts its own Vite dev server on a free local port and stops it when it finishes, so no build and no `npm run dev` are needed. `URL=<address>` uses a page that is already served instead. Set `CHROME` if Chrome is not in the default macOS location, and `FFMPEG` if `ffmpeg` is not on your path.

## Develop

You need the Node version in `.nvmrc`.

```bash
npm ci
npm run dev      # play it with hot reload
npm run check    # types, lint, tests and formatting
npm run build    # write dist/index.html
```

The built `dist/index.html` opens straight from disk. Only the leaderboard needs a network connection.

## Checks

`npm run qa` runs every browser check one after another against one server and prints `ok` or one line per failing check. `npm run qa camera share` runs only those. It exits non-zero on any failure and on Ctrl+C. A check that runs longer than 5 minutes is stopped and counted as a failure; `QA_TIMEOUT=<seconds>` changes the limit. Several browser scripts can run at once, because each Chrome picks its own free debugging port. `npm run test:tools` runs the Chrome launcher's tests; `npm test` and `npm run check` don't.

`check-screens.ts` covers the start and cleared screens: nothing starts until Start, other input is ignored, Start works by click, `Enter`, `Space` and touch without taking command, and the cleared screen waits for a player in command and counts down 10 seconds for the AI. It also covers the reward cards: nothing starts before a pick, click, touch, keys and a gamepad all pick, a held key can't pick and press Start in one go, the AI's pick shows with one second left, taking or handing over command mid-countdown works, the picked reward counts on the next battlefield, and nothing overlaps at any of the screen sizes. With a saved run planted, it also checks that `CONTINUE` and `START` fit without overlapping on desktop, phone and small phones, upright and sideways, and that click, touch, `Enter`, `Space`, the arrows, `Tab` and a gamepad reach both. A refused `CONTINUE` goes away, and there is none without a save.

`check-rewards.ts` covers the rewards kept for a run, with no screens: clearing a battlefield takes one offered reward, a named `#rewards=` takes that one each time, each of the eight shows in the value it changes, More Range and Faster Attacks change what each tower and footman does with a monster held still, a `#ff=` fast-forward takes rewards and `Start` keeps them, a new run after a defeat has none, and the same seed and option play out the same twice.

`check-jam.ts` covers tower jams, with no screens: from battlefield 3 a Sapper or a Gargoyle warns, then jams a tower, which stops shooting and recovers with no input. Killing the monster during the warning prevents the jam. Only one tower is warned or jammed at a time, guard posts are never picked, selling or upgrading a tower leaves nothing stuck, the next battlefield starts with no jam, a defeat clears a running warning, a Frost Jotun's stomp on a jammed tower keeps the longer time, and battlefields 1 and 2 have none.

`check-save.ts` covers the saved run: battlefield 2 is saved with the player in command, a reload continues the same battlefield once, `Start` and defeat delete the save, pages with `#seed=`, `#level=`, `#board=`, `#biome=`, `#k=` or `#rewards=` leave it alone (the check covers the first two) and a challenge link still offers it. `__cw.savedRun()` reads the usable save or null, and `__cw.continueSaved()` continues it from the start screen.

The start and cleared screens play generated music. A browser keeps the page silent until the first click, tap or key press, so the start music begins then. If that first gesture is Start, only the start sting plays, with no music. `__cw.audio` reads `{ready, screen, gain, steps, sting, stingSampled, sample, crackle}`: whether the audio context is running, the screen song playing (`'start'`, `'cleared'` or null), the song's fade gain (1 playing, falling to 0 over 1.2 s after Start), the song steps scheduled, the number of start stings played (one per Start, on both screens, including the cleared screen's countdown end), how many of them were the recorded sting (`stingSampled`), the recording's state (`sample`: `'pending'` while decoding, `'decoded'`, or `'fallback'` when decoding failed and the generated sting plays) and the number of crackle pops scheduled. `window.__load` reads `{pct, label}` while the loading screen is up: the percent finished and the label drawn above the bar; each read returns a fresh copy. To record what the pixel font draws, set `__cw.REC.on` to `{text(str, x, y), icon(name, x, y)}` (both optional), and set it back to `null` when done.

`check-preview.ts` covers the next wave preview on desktop, a small phone and a phone held sideways: the plate between waves shows the faces and counts of the queue that then spawns, also when the wave is called early and when a boss is next; it stays on screen and clear of every other plate and button; a wave of 15 types shows 5 faces and `+10`; and there is no plate before the first wave, during a wave or after a defeat. A tap or click on the plate reaches no pad under it and dismisses an open menu or armed tower. On the phone an open tower menu stays where it is when the plate comes or goes, and still follows its pad when the camera pans or the phone turns sideways. A menu opened between waves leaves the top of the screen with its pad once the wave starts, and stays on screen when its pad is dragged toward the bottom (also checked sideways). A menu pushed down by the plate is back at its usual place once its pad is lower than the push, and a tap on it where it covers the wave plate does not call the wave. `SHOTS=<dir>` saves screenshots.

`check-leaderboard.ts` and `check-share.ts` cover the initials form and the share picker in short upright windows: 320x480 to 599x480, 360x400 to 360x520 and 500x400 with touch, plus 360x480 with a mouse. They also cover pixel ratios 1.5, 2.5 and 2.625 and one window with safe area insets. 600x480 and the two 360x480 mouse cases check only the three buttons; the other cases also check that messages cover no button. The tap cases run at 360x440.

`check-boss-wave.ts` covers the end of a boss wave: from the blow that kills the boss nothing more comes out of the cave, with escorts still queued or reinforcements due, for the player and the AI. With reinforcements due, the boss drone also stays off during the fall. Monsters already on the road stay, the wave pays once, and the battlefield clears when the road is empty or after 40 seconds. A boss that reaches the beacon doesn't stop its escorts, a boss that isn't out yet still comes out, and a boss that takes the last life leaves no boss drone for the next run.

Each `tools/check-*.ts` script also runs alone and prints `ok` or what failed. `FILE=<built page>` makes `boss-wave`, `camera`, `costs`, `input`, `level-label`, `preview`, `progress`, `render` and `upgrade-cue` check that file instead of the dev server. `check-leaderboard.ts` and `check-share.ts` ignore `FILE`. `check-dist.ts` is the only script that needs a build: it reads `dist/index.html` without Chrome.

## Play and screenshot

```bash
node tools/cdp.ts "seed=4&ff=30" wait:2000 shot:battle eval:"__cw.G.lives"
```

`cdp.ts` runs the game in real time. Its pages show the start screen and the cleared screen, and hold the first wave until Start, unless the flags have `screens=0`, `manual` or `ff`. It accepts `wait`, `shot`, `eval`, `click`, `move` and `key` steps. Screenshots go to `tools/shots/`. `PAGE=<full address>` loads that page instead and starts no server. With `MOBILE=1` (and `DPR=3` for a phone's pixel density) it emulates a touch screen of the given size and also accepts `tap`, `drag`, `pinch`, `rotate` and `safe` steps:

```bash
MOBILE=1 DPR=3 node tools/cdp.ts "seed=4&screens=0" 390,844 wait:2000 tap:195,500 shot:phone rotate:844,390 shot:phone-wide
```

## README screenshots

```bash
node tools/shots.ts
```

`shots.ts` writes `media/screenshot.jpg`, `biomes.jpg`, `game-over.jpg`, `leaderboard.jpg` and `link-preview.jpg`, the picture on shared links, cut from the screenshot to 1200x630. It needs Chrome (`CHROME`) and ImageMagick (`MAGICK`, default `magick`). `QUALITY` sets the JPEG quality (default 88) and `BATTLE` the URL flags of the battle shot. The leaderboard fetch is stubbed in the page with made-up scores, so nothing reaches the live API.

## Record video

```bash
node tools/record.ts scan 4 200
node tools/record.ts capture 4 5130-5490,9870-10230 out.mp4
```

`record.ts` steps the game at a fixed 1/60 s, so a seed always replays the same way. `scan <seed> <seconds>` logs what happens when, `stills` saves frames, and `capture` writes a video of the given frame ranges with the game's own audio.

## Balance runs

```bash
node tools/balance.ts 1-8 90
node tools/balance.ts 1-8 60 level=5
```

`balance.ts` lets the AI commander play each seed, without drawing, until its first defeat or the time limit in game minutes. It reports:

- the wave each seed reached
- the damage each tower deals at level 3 and on each level 4 path
- for every battlefield, the lives lost to regular waves and to the boss, the unspent gold, and the share of towers at level 3 or higher

`REWARDS=` says which reward the run takes after each battlefield: `none` (the default), `ai`, `random`, or one reward by name (`towerCost`, `upgradeCost`, `damage`, `range`, `speed`, `startGold`, `startLives` or `bounty`). `none` matches the regression baseline.

`JAMS=1` adds a line for each battlefield from the third on, such as `jams L2: sapper 3 of 9 warnings, gargoyle 2 of 2 warnings`: the jams that landed out of the warnings that started. `L2` is the third battlefield. The battlefield where the run stopped gets a line too. It needs `B=1` and is off by default.

```bash
node tools/jam-summary.ts before.txt after.txt
```

`jam-summary.ts` compares a run from before a change with one after it. Both files need `V=1 B=1`, and the after run also needs `JAMS=1`. For each run it prints the median and mean defeat battlefield, the share lost on battlefields 1 to 3 and the share that got past 8. Then it says whether the first two battlefields match line for line, and gives the warnings, jams and jams per board for each battlefield from the third on. Battlefield 10 and later share a line.

`B=1` adds a line per battlefield and `V=1` a line per wave. `FILE=other.html` tests a built page, `URL=<address>` a page that is already served, and `LCAP=14` splits the later battlefields further. `score-balance.ts baseline.txt run.txt` compares two runs battlefield by battlefield.

On Linux it uses software WebGL, so Chrome for Testing's `chrome-headless-shell` works as `CHROME`.

With a fixed seed the game starts in Ashen Pass, so `level=5` and `level=10` keep each battlefield in its usual land with its usual boss. Other values pair them differently from a real run.

## Frame compare

```bash
node tools/compare-frames.ts
node tools/compare-frames.ts share-desk towers-touch
BASE=<ref> node tools/compare-frames.ts
```

`compare-frames.ts` proves that `src/` draws the same game as another git ref, `origin/main` by default. It plays 41 scripted scenes on both sides at desktop size, at phone size with touch and on a phone held sideways, and compares every pixel and a summary of the game state. The scenes cover all five lands, every tower on both paths, the menus, a boss wave, and the start, cleared, game over, share and leaderboard screens. Only the start, cleared, game over and share screens are drawn sideways. It prints `ok`, or one line per moment that differs and per scene that fails. Run it for a change that should not alter the look. When the dependencies in `package-lock.json` differ from the base, it compares nothing, says why and exits 2. A change to only the game's own version number is fine.

The base frames are cached in the system temp folder, so the first run against a new ref takes longer. `JOBS` sets how many Chromes run at once (4 by default). It ignores `URL`, because it serves both sides itself.

It can't see everything. The fight, HUD, menus and leaderboard button on a phone held sideways, the challenge line on the start screen, the cleared screen with a player in command, a score outside the top 10, the menu of a level 4 tower, the armed sell button, sound, the share picker, the sound button while sound is on, touch drag and pinch, gamepad, resizing, WebGL context loss, saved progress, offline and failed-save messages, and how board building is spread over loading frames all need another check.

## release.ts

`node tools/release.ts status` prints the last published GitHub release (read with `gh`, so it needs `gh auth login`), the version in `package.json`, and the non-merge commits since that release's tag, grouped as `feat`, `fix` and `other`. It stops with one line if `gh` fails or the tag is missing locally (run `git fetch --tags`).

`node tools/release.ts bump 1.2.0` sets that version in `package.json`, `package-lock.json`, `android/app/build.gradle.kts` and the iOS project file, and adds 1 to the Android `versionCode` and the iOS `CURRENT_PROJECT_VERSION`. It writes nothing if the new version is not plain `x.y.z` and higher than the current one, or if the four files disagree on the current version or build number.

## URL flags

Add them after `#`, as in `http://localhost:5173/#seed=4&fps=1` from `npm run dev`.

| Flag                     | Effect                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `seed=N`                 | Fix the battlefield and the run (starts in Ashen Pass)                                |
| `biome=NAME`             | Start in `ashen`, `frost`, `fen`, `ember` or `dunes`                                  |
| `level=N`, `k=N`         | Start at a later battlefield or wave; `k=6` starts with the boss wave next            |
| `rewards=MODE`           | `none`, `ai`, `random` or a reward's name; `none` hides the reward cards              |
| `ff=S`                   | Fast-forward S seconds before the first frame                                         |
| `fps=1`                  | Show frame rate and draw calls                                                        |
| `nodof=1`                | Turn off the tilt-shift blur                                                          |
| `noscale=1`              | Turn off automatic resolution scaling                                                 |
| `noopt=1`                | Refresh every shadow map every frame and blur every pixel, for comparing speed        |
| `desk=1`, `desk=0`       | Force the desktop look and steady camera, or the touch look and follow camera         |
| `manual=1`               | Do not start the loop (used by `record.ts`)                                           |
| `screens=1`, `screens=0` | Force the start and cleared screens on or off. Default: on, off with `manual` or `ff` |
| `vs=ABC-12`              | Show a challenge: initials and waves cleared, 1 to 500. Bad values are ignored        |
