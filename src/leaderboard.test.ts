import { describe, expect, it } from 'vitest'
import {
  BLOCKED,
  TOP_N,
  WAVE_CAP,
  insertEntry,
  makesTopTen,
  validWave,
  validateName,
  type Entry,
} from './leaderboard'

const nameError = 'Use 3 letters, A to Z.'

describe('validateName', () => {
  it('rejects angle brackets', () => {
    expect(validateName('<b>')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects names shorter than 3 letters', () => {
    expect(validateName('ab')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects names longer than 3 letters', () => {
    expect(validateName('abcd')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects digits', () => {
    expect(validateName('a1c')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects spaces', () => {
    expect(validateName('a c')).toEqual({ ok: false, reason: nameError })
  })

  it('does not trim spaces', () => {
    expect(validateName(' abc')).toEqual({ ok: false, reason: nameError })
  })

  it('accepts abc and uppercases it', () => {
    expect(validateName('abc')).toEqual({ ok: true, name: 'ABC' })
  })

  it('lists 5 blocked names', () => {
    expect(BLOCKED).toHaveLength(5)
  })

  for (const word of BLOCKED) {
    it(`rejects blocked name ${word.toLowerCase()}`, () => {
      expect(validateName(word.toLowerCase())).toEqual({
        ok: false,
        reason: 'That name is not allowed.',
      })
    })
  }
})

describe('validWave', () => {
  it('rejects 0', () => {
    expect(validWave(0)).toBe(false)
  })

  it('accepts 1', () => {
    expect(validWave(1)).toBe(true)
  })

  it('accepts WAVE_CAP', () => {
    expect(validWave(WAVE_CAP)).toBe(true)
  })

  it('rejects WAVE_CAP + 1', () => {
    expect(validWave(WAVE_CAP + 1)).toBe(false)
  })

  it('rejects 2.5', () => {
    expect(validWave(2.5)).toBe(false)
  })

  it('rejects NaN', () => {
    expect(validWave(NaN)).toBe(false)
  })

  it('rejects the string 5', () => {
    expect(validWave('5')).toBe(false)
  })
})

describe('makesTopTen', () => {
  it('is true on an empty board', () => {
    expect(makesTopTen([], 1)).toBe(true)
  })

  it('is true with fewer than 10 entries', () => {
    const board: Entry[] = Array.from({ length: TOP_N - 1 }, (_, i) => ({
      name: 'AAA',
      wave: 50 - i,
    }))
    expect(makesTopTen(board, 1)).toBe(true)
  })

  it('is false when tied with the 10th entry', () => {
    const board: Entry[] = Array.from({ length: TOP_N }, (_, i) => ({
      name: 'AAA',
      wave: 100 - i,
    }))
    expect(makesTopTen(board, board[TOP_N - 1]?.wave ?? 0)).toBe(false)
  })

  it('is true when above the 10th entry', () => {
    const board: Entry[] = Array.from({ length: TOP_N }, (_, i) => ({
      name: 'AAA',
      wave: 100 - i,
    }))
    expect(makesTopTen(board, (board[TOP_N - 1]?.wave ?? 0) + 1)).toBe(true)
  })
})

describe('insertEntry', () => {
  it('sorts by wave, highest first', () => {
    const board: Entry[] = [
      { name: 'AAA', wave: 30 },
      { name: 'BBB', wave: 10 },
    ]
    const next = insertEntry(board, { name: 'CCC', wave: 20 })
    expect(next.map((e) => e.name)).toEqual(['AAA', 'CCC', 'BBB'])
  })

  it('keeps existing entries ahead of a new entry on a tie', () => {
    const board: Entry[] = [
      { name: 'OLD', wave: 20 },
      { name: 'TIE', wave: 15 },
      { name: 'LOW', wave: 10 },
    ]
    const next = insertEntry(board, { name: 'NEW', wave: 15 })
    expect(next.map((e) => e.name)).toEqual(['OLD', 'TIE', 'NEW', 'LOW'])
  })

  it('caps the result at 10 entries from an 11-entry input', () => {
    const board: Entry[] = Array.from({ length: TOP_N + 1 }, (_, i) => ({
      name: `N${i}`,
      wave: 20 - i,
    }))
    const next = insertEntry(board, { name: 'NEW', wave: 1 })
    expect(next).toHaveLength(TOP_N)
    expect(next.map((e) => e.wave)).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11])
  })

  it('does not mutate its input array', () => {
    const board: Entry[] = [
      { name: 'AAA', wave: 10 },
      { name: 'BBB', wave: 30 },
    ]
    const snapshot = board.map((e) => ({ ...e }))
    const next = insertEntry(board, { name: 'CCC', wave: 20 })
    expect(board).toEqual(snapshot)
    expect(next).not.toBe(board)
  })
})
