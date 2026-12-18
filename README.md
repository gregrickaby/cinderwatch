# Cinderwatch

A self-playing 3D isometric tower defense in a single HTML file.

A handful of firelit towers hold the great beacon of a ruined keep against endless columns of monsters, across five lands from a dark mountain pass to a snowfield, a bog, a lava scar and a desert at dusk. An AI commander plays from the moment the page loads, and you can take over at any time.

**[Play it in your browser](https://gregrickaby.github.io/cinderwatch/)** · [Watch 20 seconds of gameplay](https://gregrickaby.github.io/cinderwatch/media/gameplay-20s.mp4)

![A bone giant falls apart between the towers](media/screenshot.jpg)

## What is in it

- **Four towers, four levels each**, raised piece by piece inside scaffolding: archer tower, bombard, storm spire and guard post. At the fourth level each tower takes one of two paths:
  - archer tower: a **crossbow tower** whose bolts fly far, hit hard and punch through armor, or **venom archers** whose poison keeps hurting for three seconds
  - bombard: a **rocket battery** that fires salvos at very long range, or a **great cannon** whose wide blast staggers everything it hits
  - storm spire: a **thunder spire** whose longer chains leave live roots in the ground, or a **plasma spire** whose single beam burns hotter the longer it holds
  - guard post: a **knight hall** of armored knights who hold more enemies at once, or an **assassin den** of quick blades that dodge, catch spiders and cut wraiths
- **Twenty kinds of monster**, each with its own model and trick. Skeletons, giant rats, slimes that split, shield-bearing knights and bats are joined by:
  - ghouls that run faster as they are hurt, dire wolves, and cave spiders and scarabs that slip past the guards
  - sappers whose powder keg blows up friend and foe, and wraiths that arrows and swords pass through while they fade
  - war drummers that speed up everything near them, and necromancers that raise more skeletons
  - bog toads, mummies that burst into scarabs, and brood mothers that burst into spiders
  - trolls that heal, stone golems that shrug off arrows, and gargoyles and glowing wisps in the air
- **A boss on every seventh wave, one per land**: the Bone Giant, the Frost Jotun that freezes towers, the Brood Queen, the Magma Colossus and the Buried King, with the Ogre waiting on a second visit to Ashen Pass. Each land also favors its own monsters, and tints some of them to match.
- **Battlefields that rebuild themselves.** After each boss the slab crumbles away and a new one, with a different road, assembles out of the dark.
- **Five lands.** Each new battlefield is in the next one: Ashen Pass, Frostfall (snow, a frozen stream and falling snow), Mirefen (bog pools, willows, glowing mushrooms and fireflies), Emberscar (a lava river, charred trees and ash) and Duskmesa (dunes, palms and an oasis). A page opened without a seed starts in a random one.
- **Light as the main character.** A flickering beacon, a brazier on every tower, flaming arrows, cannon flashes and chain lightning, with moving shadows.
- **A miniature look.** The scene gets an ordered dither, a depth-aware tilt-shift blur, a vignette and film grain. On a phone or tablet it is drawn at about half resolution. With a mouse it is drawn at one pixel per screen point, with a lighter blur, dither and grain.
- **No asset files.** Every model, texture and sound is generated in code.
- **A shared top 10.** When a run ends in the top 10 by wave, enter three letters (A to Z) to save it. The board lists the best ten waves from all players. Only the name and the wave are stored, and only the top 10 are kept: no account, email or IP address. The board runs on a small Cloudflare Worker with a D1 database.
- **Small comforts.** The first time each monster appears, a line says what it does. Tower menus show what the next level brings. The wave plate shows the gold for calling a wave early. Your best wave and your mute setting are remembered.

![Frostfall, Mirefen, Emberscar and Duskmesa](media/biomes.jpg)

![The battlefield breaking apart](media/crumble.jpg)

## Controls

The game needs no input. Your first command puts you in charge, and the AI commander stays out until you hand the battle back.

| Input                                          | Action                                                                                                                                                           |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hover a pad or tower                           | Highlight it and show its range                                                                                                                                  |
| Click or tap an empty pad                      | Open the build menu                                                                                                                                              |
| Click or tap a tower                           | Upgrade or sell                                                                                                                                                  |
| `1` to `4`                                     | Pick a tower kind; in a level 3 tower's menu, `1` or `2` picks its path                                                                                          |
| `U`                                            | Upgrade the hovered or selected tower (at level 3 it opens the path choice)                                                                                      |
| `X`                                            | Sell the selected tower (press twice, or click Sell twice, to confirm)                                                                                           |
| `Space`                                        | Call the next wave early                                                                                                                                         |
| `C`, or click the commander plate              | Hand command back to the AI, or take it                                                                                                                          |
| `M`                                            | Mute (remembered for next time)                                                                                                                                  |
| `P`                                            | Pause; you can still look around and build                                                                                                                       |
| `Tab`                                          | Game speed: 1x, 2x, 3x                                                                                                                                           |
| Mouse wheel or trackpad pinch                  | Zoom toward the pointer                                                                                                                                          |
| `+` and `-`, or the buttons in the corner      | Zoom in and out                                                                                                                                                  |
| Drag the ground, arrow keys or `W` `A` `S` `D` | Move the view                                                                                                                                                    |
| Double-click the ground                        | Zoom in there; again to zoom back out                                                                                                                            |
| `F`, `0`, or the Reset view button             | Return the view to the whole battlefield, where the camera holds still. On a touch screen the button says Follow the fight and hands the view back to the camera |
| `Esc`                                          | Close the menu                                                                                                                                                   |
| Gamepad                                        | Stick or D-pad selects a pad, A opens and confirms, B closes, X upgrades, Y calls the next wave                                                                  |

Browsers keep audio off until a gesture, so the first click, tap or key press turns the sound on.

### On a phone or tablet

The game plays in portrait and in landscape, and follows the screen when it turns.

| Touch                         | Action                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tap an empty pad              | Open the build menu                                                                                         |
| Tap a tower in the menu       | Show what it does and its range; tap it again to build                                                      |
| Tap a built tower             | Upgrade, or sell (sell asks for a second tap); at level 3, tap a path to see it and tap it again to take it |
| Tap the wave plate            | Call the next wave early                                                                                    |
| Tap the commander plate       | Hand command back to the AI, or take it                                                                     |
| Drag                          | Move the view                                                                                               |
| Pinch, or the + and - buttons | Zoom, out to the whole battlefield                                                                          |
| Double-tap the ground         | Zoom in there; again to zoom back out                                                                       |
| Follow the fight              | Hand the view back to the camera                                                                            |
| The buttons along the bottom  | Pause, game speed, sound, zoom and, where the browser allows it, full screen                                |

The layout keeps clear of notches and home indicators, buttons are sized for fingers, the screen is asked to stay awake while the game is open, and sound stops when the page is in the background. Added to the home screen, it opens full screen.

The browser's own double-tap and pinch zoom are turned off on the page, so the view can never get stuck zoomed in; zooming is done by the game, and every way in has a way back out.

Touch was tested with Chrome's phone emulation, not on real phones. Gamepad input has not been tested on real hardware.

## Run it

Play it online at https://gregrickaby.github.io/cinderwatch/, or build it and open `dist/index.html`. The build is one file that works from `file://` with no server and no network.

To develop, run `npm ci` and `npm run dev`.

### As an Android app

`android/` holds a small app that plays the same `dist/index.html` full screen and offline, installed from an APK without Google Play. See [android/README.md](android/README.md) to build and install it.

### As an iOS app

`ios/` holds the same kind of app for iPhone and iPad, an Xcode project around the same `dist/index.html`. See [ios/README.md](ios/README.md) to build it and get it onto a device.

## Build it

```bash
npm ci
npm run build
```

Vite bundles `src/*.ts` and three.js into one `dist/index.html`. It needs Node 26 (see `.nvmrc`). `npm run dev` serves the game with hot reload, and `npm run preview` serves the built file.

`npm run check` type-checks with tsc, runs oxlint and checks formatting with oxfmt, and `npm run format` fixes formatting. CI runs `npm run check` and the build on every push to `main`.

## Layout

| Path                                                  | Contents                                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `index.html`                                          | The page shell Vite builds from                                                          |
| `dist/index.html`                                     | The built game, one file (not committed)                                                 |
| `src/util.ts`                                         | Math, random numbers, noise                                                              |
| `src/gfx.ts`                                          | Procedural textures, the lit material, the geometry builder                              |
| `src/post.ts`                                         | Renderer and post-processing                                                             |
| `src/biome.ts`                                        | The five lands: palettes, light, weather and water settings                              |
| `src/layout.ts`, `terrain.ts`, `props.ts`, `flora.ts` | Road, stream and pad layout, terrain, scenery, plants and props of each land             |
| `src/fx.ts`, `weather.ts`                             | Lights, particles, lightning, decals, snow, ash, dust and fireflies                      |
| `src/rig.ts`, `bestiary.ts`                           | Characters built from instanced parts, debris, the models of the later monsters          |
| `src/towers.ts`, `monsters.ts`, `game.ts`             | Towers, monsters and the crowd, waves and the AI commander                               |
| `src/waves.ts`, `economy.ts`, `combat.ts`             | Wave budgets, tower and upgrade costs, monster hits, slow, burn and poison (unit tested) |
| `src/pixelfont.ts`, `ui.ts`                           | Pixel font, HUD, menus, input                                                            |
| `src/audio.ts`                                        | Synthesized sound                                                                        |
| `src/cam-state.ts`, `camera.ts`, `sfx.ts`             | Camera state and controls, positional sound effects                                      |
| `src/types.ts`                                        | Shared types                                                                             |
| `src/main.ts`                                         | Camera follow and main loop                                                              |
| `tools/`                                              | Browser checks and balance tools                                                         |
| `android/`                                            | The Android app                                                                          |
| `ios/`                                                | The iOS app                                                                              |

## Development tools

Both tools drive headless Chrome and need Node 22 or newer. Set `CHROME` if Chrome is not in the default macOS location, and `FFMPEG` if `ffmpeg` is not on your path.

```bash
node tools/cdp.js "seed=4&ff=30" wait:2000 shot:battle eval:"__cw.G.lives"
```

`cdp.js` runs the game in real time and accepts `wait`, `shot`, `eval`, `click`, `move` and `key` steps. Screenshots go to `tools/shots/`. With `MOBILE=1` (and `DPR=3` for a phone's pixel density) it emulates a touch screen of the given size and also accepts `tap`, `drag`, `pinch`, `rotate` and `safe` steps:

```bash
MOBILE=1 DPR=3 node tools/cdp.js "seed=4" 390,844 wait:2000 tap:195,500 shot:phone rotate:844,390 shot:phone-wide
```

```bash
node tools/record.js scan 4 200
node tools/record.js capture 4 5130-5490,9870-10230 out.mp4
```

`record.js` steps the game at a fixed 1/60 s, so a seed always replays the same way. `scan` logs what happens when, `stills` saves frames, and `capture` writes a video of the given frame ranges with the game's own audio.

```bash
node tools/balance.js 1-8 90
node tools/balance.js 1-8 60 level=5
```

`balance.js` lets the AI commander play each seed headless, without drawing, until its first defeat or the time limit in game minutes (90 minutes takes well under a minute per seed). It reports the wave each seed reached, how much damage each tower deals at level 3 and on each level 4 path, and for every battlefield the lives lost to regular waves and to the boss, how often the boss got through, and the unspent gold at the start of waves 2 to 6 and before the boss, and the share of towers at level 3 or higher at wave 5 and at the boss. `score-balance.js baseline.txt run.txt` compares two runs battlefield by battlefield. `B=1` adds a line per battlefield, `V=1` a line per wave, `FILE=other.html` tests another build, and `LCAP=14` splits the later battlefields further. On Linux it uses software WebGL, so Chrome for Testing's `chrome-headless-shell` works as `CHROME`. With a fixed seed the game starts in Ashen Pass, so `level=5` and `level=10` keep each battlefield in its usual land and boss; other values pair them differently from a real run.

URL flags, for example `dist/index.html#seed=4&fps=1`:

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
| `manual=1`         | Do not start the loop (used by `record.js`)                                    |

## Credits

This game was forked from [kevintngo/cinderwatch](https://github.com/kevintngo/cinderwatch), the original Cinderwatch by [kevintngo](https://github.com/kevintngo).

## License

[MIT](LICENSE). The build includes [three.js](https://threejs.org) r187, also MIT, installed from npm.
