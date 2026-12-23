import { describe, expect, it } from 'vitest'
import {
  BEST_KEY,
  bestRun,
  commandLost,
  newScore,
  resetScore,
  waveCleared,
  waveStarted,
  wavesText,
} from './command-score'

describe('command score', () => {
  it('counts a first wave taken over after it started', () => {
    const s = newScore()
    waveStarted(s, true, false)
    waveStarted(s, false, true)
    expect(s.cleared).toBe(1)
  })

  it('does not count a later wave taken over after it started', () => {
    const s = newScore()
    waveStarted(s, false, false)
    waveStarted(s, false, true)
    expect(s.cleared).toBe(0)
  })

  it('counts a boss wave cleared in command', () => {
    const s = newScore()
    waveStarted(s, false, true)
    waveCleared(s, true)
    expect(s.cleared).toBe(1)
  })

  it('does not count a boss wave taken over halfway', () => {
    const s = newScore()
    waveStarted(s, false, false)
    waveCleared(s, true)
    expect(s.cleared).toBe(0)
  })

  it('does not count a wave cleared without command', () => {
    const s = newScore()
    waveStarted(s, true, true)
    commandLost(s)
    waveCleared(s, false)
    expect(s.cleared).toBe(0)
  })

  it('counts a cleared wave once', () => {
    const s = newScore()
    waveStarted(s, false, true)
    waveCleared(s, true)
    waveCleared(s, true)
    waveStarted(s, true, true)
    expect(s.cleared).toBe(1)
  })

  it('counts a wave when the next one is called at once', () => {
    const s = newScore()
    waveStarted(s, true, true)
    waveStarted(s, false, true)
    expect(s.cleared).toBe(1)
  })

  it('leaves a count of 0 when nothing is open', () => {
    const s = newScore()
    waveCleared(s, true)
    expect(s.cleared).toBe(0)
    expect(bestRun(0, s)).toBe(0)
  })

  it('drops the count and the open wave on a reset', () => {
    const s = newScore()
    waveStarted(s, true, true)
    waveStarted(s, false, true)
    resetScore(s)
    waveCleared(s, true)
    expect(s).toEqual(newScore())
  })

  it('writes the number of waves', () => {
    expect(wavesText(0)).toBe('0 waves')
    expect(wavesText(1)).toBe('1 wave')
    expect(wavesText(12)).toBe('12 waves')
  })

  it('saves the best run under its own key', () => {
    expect(BEST_KEY).toBe('cinderwatch.bestCleared')
  })
})
