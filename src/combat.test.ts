import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AMOUNT } from './rewards'
import type { Tower } from './towers'
import type { Monster } from './types'
import type * as Util from './util'

type Fn = (...args: unknown[]) => unknown

vi.mock('./util', async (importOriginal) => ({
  ...(await importOriginal<typeof Util>()),
  rnd: vi.fn<() => number>(() => 0),
}))
vi.mock('./fx', () => ({ fxTimed: vi.fn<Fn>(), fxSparks: vi.fn<Fn>() }))
vi.mock('./terrain', () => ({ pathAt: vi.fn<Fn>(() => ({ tx: 1, tz: 0 })) }))
vi.mock('./monsters', () => ({ killMonster: vi.fn<Fn>() }))

async function load() {
  vi.resetModules()
  const combat = await import('./combat')
  const { G } = await import('./towers')
  const util = await import('./util')
  const fx = await import('./fx')
  const terrain = await import('./terrain')
  const mons = await import('./monsters')
  G.t = 12
  return { ...combat, G, rnd: vi.mocked(util.rnd), fx, terrain, kill: vi.mocked(mons.killMonster) }
}

type Ctx = Awaited<ReturnType<typeof load>>
let c: Ctx

function mon(over: Record<string, unknown> = {}, def: Record<string, unknown> = {}) {
  return {
    def: { ...def },
    hp: 10,
    dead: false,
    dying: 0,
    eth: false,
    fly: false,
    x: 0,
    y: 0,
    z: 0,
    hitH: 1,
    mass: 1,
    s: 0,
    ks: 0,
    kl: 0,
    flash: 0,
    flinch: 0,
    hitAt: 0,
    slowF: 0,
    slowT: 0,
    ...over,
  } as unknown as Monster
}

function tower() {
  return { dealt: 0, recent: 0 } as unknown as Tower
}

beforeEach(async () => {
  c = await load()
})

describe('slowMonster', () => {
  it('applies the slow as given', () => {
    const m = mon()
    c.slowMonster(m, 0.5, 2)
    expect([m.slowF, m.slowT]).toEqual([0.5, 2])
  })

  it('weakens the slow on bosses', () => {
    const m = mon({}, { boss: true })
    c.slowMonster(m, 0.5, 2)
    expect(m.slowF).toBeCloseTo(0.2)
    expect(m.slowT).toBeCloseTo(1.2)
  })

  it('scales by slowRes', () => {
    const m = mon({}, { slowRes: 0.5 })
    c.slowMonster(m, 0.4, 1)
    expect(m.slowF).toBeCloseTo(0.2)
  })

  it('keeps the larger existing values', () => {
    const m = mon({ slowF: 0.9, slowT: 5 })
    c.slowMonster(m, 0.5, 2)
    expect([m.slowF, m.slowT]).toEqual([0.9, 5])
  })
})

describe('hitMonster', () => {
  it('returns false for dead or zero-hp monsters without changes', () => {
    const dead = mon({ dead: true })
    const empty = mon({ hp: 0 })
    expect(c.hitMonster(dead, 5, 'arrow', 1, 0, null)).toBe(false)
    expect(c.hitMonster(empty, 5, 'arrow', 1, 0, null)).toBe(false)
    expect(dead.hp).toBe(10)
    expect(dead.flash).toBe(0)
  })

  it('ignores arrow and sword on ethereal monsters, with fx half the time', () => {
    for (const kind of ['arrow', 'sword']) {
      const m = mon({ eth: true })
      c.rnd.mockReturnValue(0.4)
      expect(c.hitMonster(m, 5, kind, 1, 0, null)).toBe(false)
      expect(m.hp).toBe(10)
    }
    expect(c.fx.fxTimed).toHaveBeenCalledTimes(2)
    c.rnd.mockReturnValue(0.5)
    c.hitMonster(mon({ eth: true }), 5, 'arrow', 1, 0, null)
    expect(c.fx.fxTimed).toHaveBeenCalledTimes(2)
  })

  it('halves other damage on ethereal monsters', () => {
    const m = mon({ eth: true })
    c.hitMonster(m, 4, 'blast', 0, 0, null)
    expect(m.hp).toBe(8)
  })

  it('scales arrows by armor and pierce, with sparks when rnd is low', () => {
    const m = mon({}, { armor: 0.5 })
    c.rnd.mockReturnValue(0.3)
    c.hitMonster(m, 4, 'arrow', 0, 0, null, 0.5)
    expect(m.hp).toBeCloseTo(10 - 4 * 0.75)
    expect(c.fx.fxSparks).toHaveBeenCalledTimes(1)
    c.rnd.mockReturnValue(0.5)
    c.hitMonster(mon({}, { armor: 0.5 }), 4, 'arrow', 0, 0, null, 0.5)
    expect(c.fx.fxSparks).toHaveBeenCalledTimes(1)
  })

  it('does not scale non-arrow hits by armor', () => {
    const m = mon({}, { armor: 0.5 })
    c.hitMonster(m, 4, 'sword', 0, 0, null)
    expect(m.hp).toBe(6)
    expect(c.fx.fxSparks).not.toHaveBeenCalled()
  })

  it('sets flash, hitAt and a full flinch', () => {
    const m = mon({ flinch: 0.5 })
    expect(c.hitMonster(m, 1, 'arrow', 0, 0, null)).toBe(false)
    expect([m.flash, m.flinch, m.hitAt]).toEqual([1, 1, 12])
  })

  it('keeps the boss flinch at least 0.25', () => {
    const low = mon({ flinch: 0 }, { boss: true })
    const high = mon({ flinch: 0.8 }, { boss: true })
    c.hitMonster(low, 1, 'arrow', 0, 0, null)
    c.hitMonster(high, 1, 'arrow', 0, 0, null)
    expect(low.flinch).toBe(0.25)
    expect(high.flinch).toBe(0.8)
  })

  it('knocks back per kind, divided by sqrt(mass)', () => {
    const cases: [string, number][] = [
      ['blast', 2.6],
      ['sword', 1.3],
      ['arrow', 0.7],
      ['other', 0.2],
    ]
    for (const [kind, kb] of cases) {
      const m = mon({ mass: 4 })
      c.hitMonster(m, 1, kind, 2, 3, null)
      expect(m.ks).toBeCloseTo((2 * kb) / 2)
      expect(m.kl).toBeCloseTo((3 * kb) / 2)
    }
  })

  it('skips knockback for flyers or zero direction', () => {
    const fly = mon({ fly: true })
    const still = mon()
    c.hitMonster(fly, 1, 'blast', 1, 1, null)
    c.hitMonster(still, 1, 'blast', 0, 0, null)
    expect([fly.ks, fly.kl, still.ks, still.kl]).toEqual([0, 0, 0, 0])
    expect(c.terrain.pathAt).not.toHaveBeenCalled()
  })

  it('credits the tower and tolerates a null tower', () => {
    const t = tower()
    c.hitMonster(mon(), 3, 'arrow', 0, 0, t)
    expect([t.dealt, t.recent]).toEqual([3, 3])
    expect(() => c.hitMonster(mon(), 3, 'arrow', 0, 0, null)).not.toThrow()
  })

  it('kills on lethal damage and passes the context on', () => {
    const m = mon({ hp: 2 })
    const t = tower()
    expect(c.hitMonster(m, 5, 'sword', 1, -1, t)).toBe(true)
    expect(c.kill).toHaveBeenCalledWith(m, 'sword', 1, -1, t)
  })

  it('does not call killMonster on a non-lethal hit', () => {
    expect(c.hitMonster(mon(), 1, 'sword', 0, 0, null)).toBe(false)
    expect(c.kill).not.toHaveBeenCalled()
  })
})

describe('burnMonster', () => {
  it('ignores dead, empty and dying monsters', () => {
    for (const over of [{ dead: true }, { hp: 0 }, { dying: 1 }]) {
      const m = mon(over)
      const hp = m.hp
      c.burnMonster(m, 3, tower(), 'fire')
      expect(m.hp).toBe(hp)
    }
    expect(c.kill).not.toHaveBeenCalled()
  })

  it('damages, flashes at least 0.3 and credits the tower', () => {
    const m = mon({ flash: 0.1 })
    const t = tower()
    c.burnMonster(m, 3, t, 'fire')
    expect([m.hp, m.flash, m.hitAt, t.dealt, t.recent]).toEqual([7, 0.3, 12, 3, 3])
    const bright = mon({ flash: 1 })
    c.burnMonster(bright, 1, t, 'fire')
    expect(bright.flash).toBe(1)
    expect(c.kill).not.toHaveBeenCalled()
  })

  it('tolerates a missing tower at runtime', () => {
    const m = mon()
    c.burnMonster(m, 3, null as unknown as Tower, 'fire')
    expect(m.hp).toBe(7)
  })

  it('kills with zero direction on lethal damage', () => {
    const m = mon({ hp: 1 })
    const t = tower()
    c.burnMonster(m, 3, t, 'fire')
    expect(c.kill).toHaveBeenCalledWith(m, 'fire', 0, 0, t)
  })
})

describe('poisonMonster', () => {
  it('starts a fresh poison', () => {
    const m = mon()
    const t = tower()
    c.poisonMonster(m, 2, 4, t)
    expect(m).toMatchObject({ poisonD: 2, poisonT: 4, poisonBy: t })
  })

  it('replaces a weaker dose with a stronger one', () => {
    const m = mon({ poisonD: 1, poisonT: 3 })
    const t = tower()
    c.poisonMonster(m, 2, 1, t)
    expect(m).toMatchObject({ poisonD: 2, poisonT: 3, poisonBy: t })
  })

  it('keeps a stronger dose while plenty of time remains', () => {
    const m = mon({ poisonD: 5, poisonT: 3 })
    c.poisonMonster(m, 2, 6, null)
    expect(m).toMatchObject({ poisonD: 5, poisonT: 6 })
    expect(m.poisonBy).toBeUndefined()
  })

  it('replaces a stronger dose once it is nearly spent', () => {
    const m = mon({ poisonD: 5, poisonT: 0.4 })
    c.poisonMonster(m, 2, 1, null)
    expect(m).toMatchObject({ poisonD: 2, poisonT: 1, poisonBy: null })
  })
})

describe('the damage reward', () => {
  beforeEach(() => {
    c.G.rewards = { ...c.G.rewards, damage: 2 }
  })

  it('raises what a tower deals by hit, burn and poison', () => {
    const t = tower(),
      hit = mon(),
      burnt = mon(),
      sick = mon()
    c.hitMonster(hit, 5, 'bolt', 0, 0, t)
    c.burnMonster(burnt, 5, t, 'shock')
    c.poisonMonster(sick, 5, 1, t)
    const dealt = 5 * (1 + AMOUNT.damage * 2)
    expect(hit.hp).toBeCloseTo(10 - dealt)
    expect(burnt.hp).toBeCloseTo(10 - dealt)
    expect(sick.poisonD).toBeCloseTo(dealt)
    expect(t.dealt).toBeCloseTo(dealt * 2)
  })

  it('leaves damage with no tower behind it alone', () => {
    const m = mon()
    c.hitMonster(m, 5, 'blast', 0, 0, null)
    c.poisonMonster(m, 5, 1, null)
    expect(m.hp).toBe(5)
    expect(m.poisonD).toBe(5)
  })
})
