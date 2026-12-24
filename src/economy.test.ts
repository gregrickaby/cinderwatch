import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AMOUNT } from './rewards'
import type { Tower } from './towers'

async function load() {
  vi.resetModules()
  const eco = await import('./economy')
  const { G, TOWER } = await import('./towers')
  G.level = 0
  const tower = (kind: string, lvl: number) => ({ kind, lvl, def: TOWER[kind] }) as unknown as Tower
  return { ...eco, G, tower }
}

type Ctx = Awaited<ReturnType<typeof load>>
let c: Ctx

beforeEach(async () => {
  c = await load()
})

describe('costMul', () => {
  it('is 1 up to level 3 and rises by 0.35 per level after', () => {
    for (const L of [0, 1, 3]) {
      c.G.level = L
      expect(c.costMul()).toBe(1)
    }
    c.G.level = 4
    expect(c.costMul()).toBeCloseTo(1.35)
    c.G.level = 8
    expect(c.costMul()).toBeCloseTo(2.75)
    expect(c.COST_K).toBe(0.35)
  })
})

describe('baseUpgradeCost', () => {
  it('reads the def cost for levels 0 and 1', () => {
    expect(c.baseUpgradeCost(c.tower('archer', 0))).toBe(90)
    expect(c.baseUpgradeCost(c.tower('archer', 1))).toBe(140)
  })

  it('reads the path cost at level 2, default path 0', () => {
    expect(c.baseUpgradeCost(c.tower('archer', 2))).toBe(250)
    expect(c.baseUpgradeCost(c.tower('archer', 2), 0)).toBe(250)
    expect(c.baseUpgradeCost(c.tower('archer', 2), 1)).toBe(230)
  })

  it('is 0 at max level', () => {
    expect(c.baseUpgradeCost(c.tower('archer', 3))).toBe(0)
  })
})

describe('upgradeCost', () => {
  it('is unchanged at levels 0 to 3', () => {
    for (const L of [0, 1, 2, 3]) {
      c.G.level = L
      expect(c.upgradeCost(c.tower('archer', 0))).toBe(90)
      expect(c.upgradeCost(c.tower('archer', 1))).toBe(140)
      expect(c.upgradeCost(c.tower('archer', 2), 0)).toBe(250)
      expect(c.upgradeCost(c.tower('archer', 2), 1)).toBe(230)
      expect(c.upgradeCost(c.tower('archer', 3))).toBe(0)
    }
  })

  it('pins level 4', () => {
    c.G.level = 4
    expect(c.upgradeCost(c.tower('archer', 0))).toBe(120)
    expect(c.upgradeCost(c.tower('archer', 1))).toBe(190)
    expect(c.upgradeCost(c.tower('archer', 2), 0)).toBe(340)
    expect(c.upgradeCost(c.tower('archer', 2), 1)).toBe(310)
    expect(c.upgradeCost(c.tower('archer', 3))).toBe(0)
  })

  it('pins level 8', () => {
    c.G.level = 8
    expect(c.upgradeCost(c.tower('archer', 0))).toBe(250)
    expect(c.upgradeCost(c.tower('archer', 1))).toBe(385)
    expect(c.upgradeCost(c.tower('archer', 2), 0)).toBe(690)
    expect(c.upgradeCost(c.tower('archer', 2), 1)).toBe(635)
    expect(c.upgradeCost(c.tower('archer', 3))).toBe(0)
  })

  it('rounds to a multiple of 5', () => {
    c.G.level = 4
    expect(c.upgradeCost(c.tower('bombard', 0))).toBe(175)
    c.G.level = 8
    expect(c.upgradeCost(c.tower('bombard', 0))).toBe(360)
    for (const L of [4, 5, 6, 7, 8, 9]) {
      c.G.level = L
      for (const kind of ['archer', 'bombard', 'spire', 'guard'])
        for (const lvl of [0, 1, 2]) expect(c.upgradeCost(c.tower(kind, lvl))! % 5).toBe(0)
    }
  })
})

describe('rewards', () => {
  it('buildCost is the base cost without rewards', () => {
    expect(c.buildCost('archer')).toBe(c.tower('archer', 0).def.cost[0])
  })

  it('cheaper builds and upgrades are rounded to 5 and never below it', () => {
    const base = c.tower('archer', 0).def.cost[0]!
    c.G.rewards = { ...c.G.rewards, towerCost: 1, upgradeCost: 1 }
    expect(c.buildCost('archer')).toBe(Math.round((base * 0.9) / 5) * 5)
    expect(c.upgradeCost(c.tower('archer', 1))).toBe(
      Math.round((140 * (1 - AMOUNT.upgradeCost)) / 5) * 5,
    )
    c.G.rewards = { ...c.G.rewards, towerCost: 999, upgradeCost: 999 }
    expect(c.buildCost('archer')).toBe(5)
    expect(c.upgradeCost(c.tower('archer', 1))).toBe(5)
    expect(c.upgradeCost(c.tower('archer', 3))).toBe(0)
  })

  it('towerRange grows with the range reward', () => {
    const def = c.tower('archer', 0).def
    expect(c.towerRange(def, 1)).toBe(def.range[1])
    c.G.rewards = { ...c.G.rewards, range: 2 }
    expect(c.towerRange(def, 1)).toBeCloseTo(def.range[1]! * (1 + AMOUNT.range * 2))
  })

  it('ringRange leaves guard rings at the plain range', () => {
    const def = c.tower('archer', 0).def
    c.G.rewards = { ...c.G.rewards, range: 2 }
    expect(c.ringRange('guard', def, 1)).toBe(def.range[1])
    expect(c.ringRange('archer', def, 1)).toBe(c.towerRange(def, 1))
  })
})

describe('re-export from towers', () => {
  it('exposes the same functions', async () => {
    const t = await import('./towers')
    expect(t.upgradeCost).toBe(c.upgradeCost)
    expect(t.baseUpgradeCost).toBe(c.baseUpgradeCost)
  })
})

describe('sellTower', () => {
  it('refunds 60 percent of spent, rounded, and removes the tower', async () => {
    vi.resetModules()
    const { sellTower } = await import('./game')
    const { G } = await import('./towers')
    G.phase = 'play'
    G.gold = 10
    const sell = vi.fn<() => void>()
    const t = { alive: true, spent: 123, sell } as never
    G.towers = [{} as never, t]
    expect(sellTower(t)).toBe(true)
    expect(G.gold).toBe(10 + 74)
    expect(sell).toHaveBeenCalledOnce()
    expect(G.towers).toHaveLength(1)
  })

  it('ignores missing, dead, and out-of-play sells', async () => {
    vi.resetModules()
    const { sellTower } = await import('./game')
    const { G } = await import('./towers')
    G.gold = 10
    G.phase = 'play'
    const sell = vi.fn<() => void>()
    expect(sellTower(null)).toBe(false)
    expect(sellTower({ alive: false, spent: 100, sell } as never)).toBe(false)
    G.phase = 'rise'
    expect(sellTower({ alive: true, spent: 100, sell } as never)).toBe(false)
    expect(G.gold).toBe(10)
    expect(sell).not.toHaveBeenCalled()
  })
})
