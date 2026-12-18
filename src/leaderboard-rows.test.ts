import { describe, expect, it } from 'vitest'
import { ordinal, rowsFor, statusFor } from './leaderboard-rows'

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

describe('ordinal', () => {
  it('labels ranks 1 to 10', () => {
    expect([1, 2, 3, 4, 10].map(ordinal)).toEqual(['1ST', '2ND', '3RD', '4TH', '10TH'])
  })
  it('uses TH for the teens', () => {
    expect([11, 12, 13, 21, 22].map(ordinal)).toEqual(['11TH', '12TH', '13TH', '21ST', '22ND'])
  })
})
