import { describe, expect, it } from 'vitest'
import { rowsFor, statusFor } from './leaderboard-rows'

const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ name: 'AB' + i, wave: 100 - i }))

describe('rowsFor', () => {
  it('returns no rows for an empty board', () => {
    expect(rowsFor([])).toEqual([])
  })
  it('ranks three rows from 1', () => {
    expect(rowsFor(mk(3))).toEqual([
      { rank: 1, name: 'AB0', wave: 100 },
      { rank: 2, name: 'AB1', wave: 99 },
      { rank: 3, name: 'AB2', wave: 98 },
    ])
  })
  it('caps at ten rows', () => {
    const rows = rowsFor(mk(12))
    expect(rows).toHaveLength(10)
    expect(rows[9]!.rank).toBe(10)
  })
})

describe('statusFor', () => {
  it('is offline for null', () => {
    expect(statusFor(null)).toBe('offline')
  })
  it('is empty for no rows', () => {
    expect(statusFor([])).toBe('empty')
  })
  it('is ok with rows', () => {
    expect(statusFor(mk(2))).toBe('ok')
  })
})
