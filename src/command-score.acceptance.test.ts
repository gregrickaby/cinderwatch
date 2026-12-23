import { describe, expect, it } from 'vitest'
import {
  bestRun,
  commandLost,
  newScore,
  waveCleared,
  waveStarted,
  type CommandScore,
} from './command-score'

const start = (s: CommandScore, n: number, inCommand: boolean) =>
  waveStarted(s, (n - 1) % 7 === 0, inCommand)

function play(s: CommandScore, from: number, to: number, inCommand: boolean) {
  for (let n = from; n <= to; n++) {
    start(s, n, inCommand)
    if (n % 7 === 0) waveCleared(s, inCommand)
  }
}

describe('command score', () => {
  it('AI clears 10 waves, the player takes over and clears 2: the score is 2', () => {
    const s = newScore()
    play(s, 1, 10, false)
    play(s, 11, 12, true)
    start(s, 13, true)
    expect(s.cleared).toBe(2)
  })

  it('the player commands every wave and loses on wave 13: the score is 12', () => {
    const s = newScore()
    play(s, 1, 13, true)
    expect(s.cleared).toBe(12)
  })

  it('command handed to the AI and taken back within one wave: that wave does not count', () => {
    const s = newScore()
    play(s, 1, 3, true)
    commandLost(s)
    play(s, 4, 4, true)
    expect(s.cleared).toBe(2)
    play(s, 5, 5, true)
    expect(s.cleared).toBe(3)
  })

  it('AI plays the whole run: Best run does not change', () => {
    const ai = newScore()
    play(ai, 1, 20, false)
    start(ai, 21, false)
    expect(bestRun(5, ai)).toBe(5)
    expect(bestRun(0, ai)).toBe(0)
    const player = newScore()
    play(player, 1, 20, true)
    start(player, 21, true)
    expect(bestRun(5, player)).toBe(20)
  })
})
