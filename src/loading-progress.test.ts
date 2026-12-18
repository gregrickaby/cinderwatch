import { describe, expect, it } from 'vitest'
import { buildLabel, clampPct, fitText, progressAfter, pctText, wrapText } from './loading-progress'

const m = (s: string) => s.length * 6

describe('progressAfter', () => {
  it('weights completed steps by share', () => {
    expect(progressAfter([1, 3], 0)).toBe(0)
    expect(progressAfter([1, 3], 1)).toBe(0.25)
    expect(progressAfter([1, 3], 2)).toBe(1)
  })
  it('clamps the step count', () => {
    expect(progressAfter([1, 3], -4)).toBe(0)
    expect(progressAfter([1, 3], 9)).toBe(1)
  })
  it('handles empty and zero weight lists', () => {
    expect(progressAfter([], 0)).toBe(1)
    expect(progressAfter([0, 0], 1)).toBe(1)
  })
  it('never goes down as steps complete', () => {
    let last = 0
    for (let i = 0; i <= 4; i++) {
      const p = progressAfter([2, 1, 5, 1], i)
      expect(p).toBeGreaterThanOrEqual(last)
      last = p
    }
  })
})

describe('clampPct', () => {
  it('rounds and clamps to 0..100', () => {
    expect(clampPct(0.456)).toBe(46)
    expect(clampPct(-1)).toBe(0)
    expect(clampPct(3)).toBe(100)
    expect(clampPct(NaN)).toBe(0)
  })
  it('never falls below the previous value', () => {
    expect(clampPct(0.2, 50)).toBe(50)
    expect(clampPct(0.8, 50)).toBe(80)
  })
})

describe('pctText', () => {
  it('formats a percent', () => expect(pctText(7)).toBe('7%'))
})

describe('fitText', () => {
  it('keeps text that fits', () => expect(fitText('ABC', m, 100)).toBe('ABC'))
  it('truncates with dots by measured width', () => {
    const t = fitText('ABCDEFGHIJ', m, 6 * 6)
    expect(t.endsWith('...')).toBe(true)
    expect(m(t)).toBeLessThanOrEqual(36)
  })
  it('returns dots when nothing fits', () => expect(fitText('ABCDEF', m, 1)).toBe('...'))
})

describe('buildLabel', () => {
  const names = ['TERRAIN', 'FLORA', 'PROPS', 'MONSTERS']
  it('names the current step and the next ones', () => {
    expect(buildLabel(names, 0, m, 1000)).toBe('LOADING (TERRAIN, FLORA, PROPS, MONSTERS)')
    expect(buildLabel(names, 2, m, 1000)).toBe('LOADING (PROPS, MONSTERS)')
  })
  it('drops names and adds dots to fit the budget', () => {
    const l = buildLabel(names, 0, m, m('LOADING (TERRAIN, FLORA, ...)'))
    expect(l).toBe('LOADING (TERRAIN, FLORA, ...)')
  })
  it('truncates when even one name will not fit', () => {
    const l = buildLabel(names, 0, m, 60)
    expect(m(l)).toBeLessThanOrEqual(60)
    expect(l.endsWith('...')).toBe(true)
  })
  it('says plain LOADING when done or empty', () => {
    expect(buildLabel(names, 4, m, 1000)).toBe('LOADING')
    expect(buildLabel([], 0, m, 1000)).toBe('LOADING')
  })
})

describe('wrapText', () => {
  const m = (s: string) => s.length
  it('wraps words greedily to the budget', () => {
    expect(wrapText('ONE TWO THREE FOUR', m, 9)).toEqual(['ONE TWO', 'THREE', 'FOUR'])
  })
  it('keeps short text on one line', () => {
    expect(wrapText('HELLO WORLD', m, 40)).toEqual(['HELLO WORLD'])
  })
  it('shortens a word wider than the budget', () => {
    expect(wrapText('A SUPERCALIFRAGILISTIC B', m, 8).every((l) => l.length <= 8)).toBe(true)
  })
  it('returns no lines for empty text', () => {
    expect(wrapText('   ', m, 8)).toEqual([])
  })
})
