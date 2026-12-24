import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Board } from './types'

async function load() {
  vi.resetModules()
  const waves = await import('./waves')
  const { G } = await import('./towers')
  const { BIOMES } = await import('./biome')
  G.B = { bio: BIOMES[0] } as unknown as Board
  G.level = 0
  G.k = 0
  G.phase = 'play'
  G.press = 1
  G.waveLeaks = 0
  G.lives = 20
  G.gold = 0
  return { ...waves, G, BIOMES }
}

type Ctx = Awaited<ReturnType<typeof load>>
let c: Ctx

beforeEach(async () => {
  c = await load()
})

const cost = (q: { type: string }[], roster: Ctx['ROSTER']) =>
  q.reduce((a, e) => a + (roster[e.type]?.[0] ?? 0), 0)

describe('labels', () => {
  it('WPL is 7', () => {
    expect(c.WPL).toBe(7)
  })

  it('progressLabel reads battlefield and wave', () => {
    c.G.level = 3
    c.G.k = 3
    expect(c.progressLabel()).toBe('Battlefield 4 · Wave 3/7')
  })

  it('rise phase reads wave 1', () => {
    c.G.level = 3
    c.G.k = 5
    c.G.phase = 'rise'
    expect(c.progressLabel()).toBe('Battlefield 4 · Wave 1/7')
    expect(c.waveLabel()).toBe('Wave 1/7')
  })

  it('k = 0 reads wave 1', () => {
    expect(c.waveLabel()).toBe('Wave 1/7')
  })
})

describe('waveMenu', () => {
  it('waves 5 and 6 use the wave-4 roster', () => {
    const w4 = c.waveMenu(4, 0)
    expect(c.waveMenu(5, 0)).toEqual(w4)
    expect(c.waveMenu(6, 0)).toEqual(w4)
    expect(w4.map((e) => e[0])).toEqual([
      'skel',
      'rat',
      'bat',
      'ghoul',
      'slime',
      'spider',
      'knight',
      'wolf',
      'bomber',
      'wraith',
    ])
  })

  it('wave 7 opens the late roster', () => {
    const w7 = c.waveMenu(7, 0)
    expect(w7.map((e) => e[0])).toEqual([
      'skel',
      'rat',
      'bat',
      'ghoul',
      'slime',
      'spider',
      'knight',
      'wolf',
      'bomber',
      'wraith',
      'toad',
      'wisp',
      'necro',
    ])
    expect(w7.find((e) => e[0] === 'necro')![1]).toBeCloseTo(2.97)
  })

  it('weights new types by 2.2 on their first wave', () => {
    expect(c.waveMenu(2, 0).find((e) => e[0] === 'ghoul')![1]).toBeCloseTo(7.04)
  })

  it('level raises the wave index', () => {
    const names = c.waveMenu(3, 2).map((e) => e[0])
    expect(names).toContain('brood')
    expect(names).toContain('mummy')
  })

  it('a zero biome multiplier removes a type', () => {
    c.G.B = { bio: { ...c.BIOMES[0]!, mobs: { ghoul: 0 } } } as unknown as Board
    expect(c.waveMenu(4, 0).map((e) => e[0])).not.toContain('ghoul')
  })
})

describe('bossType', () => {
  it('cycles the biome boss list every biome cycle', () => {
    expect(c.BIOMES[0]!.boss).toEqual(['giant', 'ogre'])
    c.G.level = 0
    expect(c.bossType()).toBe('giant')
    c.G.level = c.BIOMES.length
    expect(c.bossType()).toBe('ogre')
    c.G.level = c.BIOMES.length * 2
    expect(c.bossType()).toBe('giant')
  })
})

describe('buildWave', () => {
  it('is sorted by time', () => {
    for (let k = 1; k <= 7; k++) {
      const q = c.buildWave(k, 2)
      for (let i = 1; i < q.length; i++) expect(q[i]!.t).toBeGreaterThanOrEqual(q[i - 1]!.t)
    }
  })

  it('pins wave sizes in one seeded sequence at level 0', () => {
    const sizes = [1, 2, 3, 4, 5, 6, 7].map((k) => c.buildWave(k, 0).length)
    expect(sizes).toEqual([9, 12, 16, 33, 24, 31, 16])
  })

  it('spends at least the budget 34 + 25 * (k - 1) and not much more', () => {
    for (let k = 1; k <= 6; k++) {
      const budget = 34 + 25 * (k - 1)
      const spent = cost(c.buildWave(k, 0), c.ROSTER)
      expect(spent).toBeGreaterThanOrEqual(budget)
      expect(spent).toBeLessThan(budget + 40)
    }
  })

  it('scales the budget by level and press', () => {
    const base = cost(c.buildWave(3, 0), c.ROSTER)
    c.G.level = 4
    const lvl = cost(c.buildWave(3, 4), c.ROSTER)
    expect(lvl).toBeGreaterThanOrEqual(84 * 2)
    expect(lvl).toBeGreaterThan(base)
    c.G.level = 0
    c.G.press = 2
    const pressed = cost(c.buildWave(3, 0), c.ROSTER)
    expect(pressed).toBeGreaterThanOrEqual(84 * 2)
  })

  it('scales hpMul by wave, level and press', () => {
    expect(c.buildWave(1, 0)[0]!.hpMul).toBe(1)
    expect(c.buildWave(2, 0)[0]!.hpMul).toBeCloseTo(1.13)
    expect(c.buildWave(5, 0)[0]!.hpMul).toBeCloseTo(1.52)
    c.G.press = 1.5
    c.G.level = 2
    expect(c.buildWave(3, 2)[0]!.hpMul).toBeCloseTo(2.08593)
  })

  it('toughens monsters and the boss by foeHealth of the rewards owned', async () => {
    const { addReward, foeHealth, newRewards } = await import('./rewards')
    c.G.rewards = newRewards()
    const plain = [c.buildWave(2, 0)[0]!, c.buildWave(7, 0).find((e) => e.t === 2.2)!]
    c.G.rewards = addReward(addReward(newRewards(), 'damage'), 'range')
    const tough = [c.buildWave(2, 0)[0]!, c.buildWave(7, 0).find((e) => e.t === 2.2)!]
    for (let i = 0; i < 2; i++)
      expect(tough[i]!.hpMul! / plain[i]!.hpMul!).toBeCloseTo(foeHealth(c.G.rewards))
  })

  it('wave 7 holds one boss entry at t 2.2, not first in the sorted queue', () => {
    const q = c.buildWave(7, 0)
    expect(q.filter((e) => e.type === 'giant')).toEqual([{ t: 2.2, type: 'giant', hpMul: 1.9 }])
    expect(q[0]!.type).not.toBe('giant')
    expect(cost(q, c.ROSTER)).toBeGreaterThanOrEqual(Math.floor((34 + 25 * 4) * 0.7))
  })

  it('pins boss hpMul at L0, L1, L4, L8, L10', () => {
    const got = [0, 1, 4, 8, 10].map((L) => {
      c.G.level = L
      const e = c.buildWave(7, L).find((x) => x.t === 2.2)!
      return [e.type, e.hpMul] as const
    })
    expect(got[0]).toEqual(['giant', 1.9])
    expect(got[1]![0]).toBe('giant')
    expect(got[1]![1]).toBeCloseTo(4.0145)
    expect(got[2]![0]).toBe('giant')
    expect(got[2]![1]).toBeCloseTo(4.238)
    expect(got[3]).toEqual(['ogre', 5])
    expect(got[4]![0]).toBe('giant')
    expect(got[4]![1]).toBeCloseTo(6.25)
  })

  it('boss hpMul takes press to the power 0.4', () => {
    c.G.press = 2
    c.G.level = 2
    const boss = c.buildWave(7, 2).find((x) => x.type === 'giant')!
    c.G.press = 1
    const base = c.buildWave(7, 2).find((x) => x.type === 'giant')!
    expect(boss.hpMul! / base.hpMul!).toBeCloseTo(2 ** 0.4)
  })

  it('caps heavy monsters per wave by level', () => {
    c.G.B = {
      bio: { ...c.BIOMES[0]!, mobs: { brute: 1000 }, early: { brute: 1 } },
    } as unknown as Board
    const q = c.buildWave(4, 0)
    expect(q.filter((e) => e.type === 'brute').length).toBeLessThanOrEqual(1)
  })

  it('is repeatable after reseeding', async () => {
    const a = c.buildWave(4, 3)
    expect(c.buildWave(4, 3)).not.toEqual(a)
    const c2 = await load()
    expect(c2.buildWave(4, 3)).toEqual(a)
  })
})

describe('endWave', () => {
  it('no leaks raises press by 1.17', () => {
    c.endWave()
    expect(c.G.press).toBeCloseTo(1.17)
  })

  it('1 and 2 leaks leave press alone', () => {
    for (const l of [1, 2]) {
      c.G.press = 1
      c.G.waveLeaks = l
      c.endWave()
      expect(c.G.press).toBe(1)
    }
  })

  it('3 to 5 leaks scale press by 0.9', () => {
    for (const l of [3, 5]) {
      c.G.press = 1
      c.G.waveLeaks = l
      c.endWave()
      expect(c.G.press).toBeCloseTo(0.9)
    }
  })

  it('6 or more leaks scale press by 0.8', () => {
    c.G.waveLeaks = 6
    c.endWave()
    expect(c.G.press).toBeCloseTo(0.8)
  })

  it('low lives scale press by 0.9 more', () => {
    c.G.waveLeaks = 1
    c.G.lives = 6
    c.endWave()
    expect(c.G.press).toBeCloseTo(0.9)
    c.G.press = 1
    c.G.lives = 7
    c.endWave()
    expect(c.G.press).toBe(1)
  })

  it('clamps press at 0.6 below', () => {
    c.G.press = 0.7
    c.G.waveLeaks = 7
    c.endWave()
    expect(c.G.press).toBe(0.6)
  })

  it('clamps press at 2.2 plus 0.05 per level from level 5 up to level 10', () => {
    for (const [level, max] of [
      [0, 2.2],
      [4, 2.2],
      [6, 2.3],
      [10, 2.5],
      [14, 2.5],
    ] as const) {
      c.G.level = level
      c.G.press = 2.4
      c.G.waveLeaks = 1
      c.endWave()
      expect(c.G.press).toBeCloseTo(Math.min(2.4, max))
    }
  })

  it('pays gold 24 + 9k + 10L', () => {
    c.G.k = 3
    c.G.level = 2
    c.G.gold = 100
    c.endWave()
    expect(c.G.gold).toBe(100 + 24 + 27 + 20)
  })
})

const entries = (...types: string[]) => types.map((type, t) => ({ type, t }))

describe('wavePreview', () => {
  it('puts bosses first, then the largest count', () => {
    expect(c.wavePreview(entries('skel', 'rat', 'rat', 'giant'))).toEqual([
      { type: 'giant', count: 1, boss: true },
      { type: 'rat', count: 2, boss: false },
      { type: 'skel', count: 1, boss: false },
    ])
  })

  it('keeps first-spawn order on ties', () => {
    const got = c.wavePreview(entries('wolf', 'bat', 'skel', 'bat', 'wolf', 'skel'))
    expect(got.map((p) => p.type)).toEqual(['wolf', 'bat', 'skel'])
  })

  it('is empty for an empty queue', () => {
    expect(c.wavePreview([])).toEqual([])
  })
})

describe('takeWave', () => {
  it('builds wave G.k when nothing is stored', async () => {
    c.G.k = 1
    const got = c.takeWave()
    const c2 = await load()
    expect(got).toEqual(c2.buildWave(1, 0))
    expect(c2.G.next).toBeNull()
  })

  it('returns the stored queue once', () => {
    const stored = entries('rat')
    c.G.next = stored
    expect(c.takeWave()).toBe(stored)
    expect(c.G.next).toBeNull()
  })
})

describe('fitPreview', () => {
  const measure = (str: string) => str.length * 6
  const group = (type: string, count: number, boss = false) => ({ type, count, boss })
  // A count of one digit is 13 + 2 + 12 = 27 wide, "+2" is 12, the gap 6 and the padding 5 a side.
  const three = [group('rat', 3), group('skel', 2), group('bat', 1)]

  it('shows every group when they fit', () => {
    const got = c.fitPreview(three, measure, 103)
    expect(got.cells.map((q) => [q.type, q.label])).toEqual([
      ['rat', '×3'],
      ['skel', '×2'],
      ['bat', '×1'],
    ])
    expect(got).toMatchObject({ more: '', w: 103 })
  })

  it('shows the largest that fit and the number of other types', () => {
    const got = c.fitPreview(three, measure, 102)
    expect(got.cells.map((q) => q.type)).toEqual(['rat', 'skel'])
    expect(got).toMatchObject({ more: '+1', w: 88 })
  })

  it('keeps one group, however short the space', () => {
    expect(c.fitPreview([group('rat', 3)], measure, 10)).toMatchObject({ more: '', w: 37 })
  })

  it('keeps the boss, first, when space is short', () => {
    const got = c.fitPreview([group('giant', 1, true), ...three], measure, 70)
    expect(got.cells.map((q) => [q.type, q.label, q.w])).toEqual([['giant', 'BOSS', 43]])
    expect(got.more).toBe('+3')
  })
})
