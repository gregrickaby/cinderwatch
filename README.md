# Cinderwatch

Monsters are marching up the road to put out your beacon. Build towers, stop them, and see how many waves you can last.

Cinderwatch is a free tower defense game for your browser, phone or tablet. Press Start and a computer commander plays for you. Watch the battle, or tap a stone pad to take over whenever you like.

**[Play it in your browser](https://gregrickaby.github.io/cinderwatch/)** or [watch 20 seconds of gameplay](https://gregrickaby.github.io/cinderwatch/media/gameplay-20s.mp4).

This version started from [kevintngo/cinderwatch](https://github.com/kevintngo/cinderwatch). See [what's changed since the original](https://github.com/gregrickaby/cinderwatch/releases/tag/v1.0.0), or [all releases](https://github.com/gregrickaby/cinderwatch/releases) for what came after.

![Archer and bombard towers fight a Bone Giant on Ashen Pass, with the beacon tower burning at the top right](media/screenshot.jpg)

## How to play

- Build towers on the round stone pads beside the road. Every monster you kill earns gold for more towers and upgrades.
- You start with 20 lives. Each monster that reaches the beacon takes at least one, and the game ends when they run out.
- There are four towers: archer tower, bombard, storm spire and guard post. At the fourth and last level, you choose one of two special versions of each. An archer tower can become a crossbow tower or venom archers.
- Twenty kinds of monster come down the road. Slimes split, wraiths fade out of reach, and necromancers raise more skeletons.
- From battlefield 3, Sappers and Gargoyles can jam an archer tower, bombard or storm spire for about 3 seconds, and the tower recovers on its own. An orange ring under the tower warns you about 2 seconds before, so kill the monster in time to stop the jam. Guard posts are never jammed.
- Every seventh wave is a boss. Survive it and you move on to a new battlefield with a different road, in the next of five lands.
- Each time you clear a battlefield, you choose one of three rewards, such as stronger towers, cheaper upgrades or more starting gold. Rewards add up and last for the rest of the run, and the waves get tougher to match.
- Your run is saved at the start of each battlefield from the second on, if you are in command then. `CONTINUE` on the start screen takes you back to the start of that battlefield, once per battlefield. Pressing `START` or losing the game deletes the save.
- The waves never stop coming. Reach the top 10 and you can put your three initials on the leaderboard that all players share.
- When you lose, you can send a friend a link that challenges them to clear more waves than you did.

![The game over screen with the leaderboard and the Play again, Share score and Invite buttons](media/game-over.jpg)

![The leaderboard panel with ten ranked rows of initials and waves](media/leaderboard.jpg)

![Frostfall, Mirefen, Emberscar and Duskmesa](media/biomes.jpg)

## Controls

| Action                                 | Mouse and keyboard                                   | Touch                        |
| -------------------------------------- | ---------------------------------------------------- | ---------------------------- |
| Build                                  | Click an empty pad, or `1` to `4`                    | Tap an empty pad             |
| Upgrade or sell                        | Click a tower, or `U` to upgrade and `X` to sell     | Tap a tower                  |
| Start (start and cleared screens)      | Click the button, `Enter` or `Space`, or gamepad `A` | Tap the button               |
| Choose `CONTINUE` or `START`           | Arrow keys or `Tab`, or the D-pad                    | Tap the button               |
| Choose a reward (cleared screen)       | Click a card, or arrow keys or `Tab`, then `Enter`   | Tap a card                   |
| Call the next wave early               | `Space`                                              | Tap the wave plate           |
| Take command, or hand it back          | `C`, or click the commander plate                    | Tap the commander plate      |
| Move the view                          | Drag, arrow keys or `W` `A` `S` `D`                  | Drag                         |
| Zoom                                   | Wheel, `+` and `-`, or double-click                  | Pinch, or double-tap         |
| Reset the view                         | `F` or `0`                                           | Follow the fight             |
| Pause, speed, mute                     | `P`, `Tab`, `M`                                      | The buttons along the bottom |
| Share score, invite (game over screen) | `S`, `I`                                             | The buttons on the screen    |

You can also play with a gamepad. The stick or D-pad picks a pad, A confirms, B closes, X upgrades and Y calls the next wave. Nobody has tested this with a real gamepad yet.

## Install it

You don't have to install anything to play in your browser. If you want the app, download it from [Releases](https://github.com/gregrickaby/cinderwatch/releases):

- Android: follow the [Android steps](android/README.md). The leaderboard doesn't work in this app.
- iPhone and iPad: you have to sign the app yourself before it installs. Follow the [iOS steps](ios/README.md).

## Credits

This game was forked from [kevintngo/cinderwatch](https://github.com/kevintngo/cinderwatch), the original Cinderwatch by [kevintngo](https://github.com/kevintngo). Niko Keurulainen added the first Android and iOS apps, the fourth tower level, and the tool that tests how hard the game is.

## License

[MIT](LICENSE). The build includes [three.js](https://threejs.org), also MIT.

Want to work on the code? Start with [docs/tools.md](docs/tools.md).
