# Cinderwatch

A 3D tower defense that plays itself until you take over.

A start screen comes first. Press Start and an AI commander defends the keep's beacon for you. Click or tap a round stone pad to take over at any time. Every model and texture, and every sound but the Start sting, is generated in code, and the whole game is one HTML file. The start and cleared screens have their own dark music. It begins at your first click, tap or key press (browsers keep pages silent until then) and fades out when the battlefield starts. Start itself sounds a 1.5 s military snare roll, even as your first gesture. The recording is the one sound not generated in code: it is inlined into the page, and a generated sting plays if it cannot be decoded. Its source is `fronbondi_skegs-perc-military-snare-drum-sound-effect-502886.mp3`, supplied by the project owner, trimmed to its first 1.5 s (`src/assets/snare-roll.mp3`), and used under the Pixabay Content License (no attribution required). `M` mutes it.

**[Play it in your browser](https://gregrickaby.github.io/cinderwatch/)** or [watch 20 seconds of gameplay](https://gregrickaby.github.io/cinderwatch/media/gameplay-20s.mp4).

This version started from [kevintngo/cinderwatch](https://github.com/kevintngo/cinderwatch). See [what's changed since the original](https://github.com/gregrickaby/cinderwatch/releases/tag/v1.0.0), or [all releases](https://github.com/gregrickaby/cinderwatch/releases) for what came after.

![Archer and bombard towers fight a Bone Giant on Ashen Pass, with the beacon tower burning at the top right](media/screenshot.jpg)

## The game

- There are four towers: archer tower, bombard, storm spire and guard post. Each has four levels, and you pick one of two paths at the fourth.
- Twenty kinds of monster come down the road. Slimes split, wraiths fade out of reach, and necromancers raise more skeletons.
- Every seventh wave is a boss. After it a cleared screen shows the battlefield's monsters slain, lives lost, gold earned and time. Press Start and the battlefield crumbles, and a new one with a different road rises in the next of five lands. If the AI is in command, the next one starts by itself after 10 seconds.
- The game has no end. Reach the top 10 and you can put three letters on the shared leaderboard. It stores only those letters and the wave you reached.
- After a defeat, Share score sends a link with your initials and wave, and Invite sends a plain link to the game. Where the browser has no share sheet, the link is copied. Anyone who opens a challenge link sees the wave to beat, and the game says so when they pass it.

![The game over screen with the leaderboard and the Play again, Share score and Invite buttons](media/game-over.jpg)

![The leaderboard panel with ten ranked rows of initials and waves](media/leaderboard.jpg)

![Frostfall, Mirefen, Emberscar and Duskmesa](media/biomes.jpg)

## Controls

| Action                                 | Mouse and keyboard                                   | Touch                        |
| -------------------------------------- | ---------------------------------------------------- | ---------------------------- |
| Build                                  | Click an empty pad, or `1` to `4`                    | Tap an empty pad             |
| Upgrade or sell                        | Click a tower, or `U` to upgrade and `X` to sell     | Tap a tower                  |
| Start (start and cleared screens)      | Click the button, `Enter` or `Space`, or gamepad `A` | Tap the button               |
| Call the next wave early               | `Space`                                              | Tap the wave plate           |
| Take command, or hand it back          | `C`, or click the commander plate                    | Tap the commander plate      |
| Move the view                          | Drag, arrow keys or `W` `A` `S` `D`                  | Drag                         |
| Zoom                                   | Wheel, `+` and `-`, or double-click                  | Pinch, or double-tap         |
| Reset the view                         | `F` or `0`                                           | Follow the fight             |
| Pause, speed, mute                     | `P`, `Tab`, `M`                                      | The buttons along the bottom |
| Share score, invite (game over screen) | `S`, `I`                                             | The buttons on the screen    |

With a gamepad, the stick or D-pad selects a pad, A confirms, B closes, X upgrades and Y calls the next wave. This has not been tested on real hardware.

## Install it

[Releases](https://github.com/gregrickaby/cinderwatch/releases) have an Android APK and an unsigned iOS app. See [android/README.md](android/README.md) and [ios/README.md](ios/README.md) for how to install or build them.

## Develop

You need the Node version in `.nvmrc`.

```bash
npm ci
npm run dev      # play it with hot reload
npm run check    # types, lint, tests and formatting
npm run build    # write dist/index.html
```

The built `dist/index.html` opens straight from disk. Only the leaderboard needs a network connection.

[docs/tools.md](docs/tools.md) covers the browser checks, balance runs, video capture and URL flags.

## Credits

This game was forked from [kevintngo/cinderwatch](https://github.com/kevintngo/cinderwatch), the original Cinderwatch by [kevintngo](https://github.com/kevintngo). Niko Keurulainen added the first Android and iOS apps, the fourth tower level and the balance harness.

## License

[MIT](LICENSE). The build includes [three.js](https://threejs.org), also MIT.
