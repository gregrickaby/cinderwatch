import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  C,
  HPI,
  PI,
  TAU,
  angDamp,
  angDiff,
  clamp,
  damp,
  dist2,
  easeIn,
  easeInOut,
  easeOut,
  easeOutBack,
  fbm,
  h2,
  lerp,
  makeRng,
  mixC,
  mulC,
  n1,
  pfbm,
  rnd,
  rr,
  sat,
  smooth,
  swapRemove,
  vnoise,
} from './00-util'

describe('constants', () => {
  it('derive from pi', () => {
    expect(PI).toBe(Math.PI)
    expect(TAU).toBe(Math.PI * 2)
    expect(HPI).toBe(Math.PI / 2)
  })
})

describe('scalar helpers', () => {
  it('clamp', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(11, 0, 10)).toBe(10)
  })
  it('sat', () => {
    expect(sat(0.3)).toBe(0.3)
    expect(sat(-2)).toBe(0)
    expect(sat(2)).toBe(1)
  })
  it('lerp', () => {
    expect(lerp(2, 4, 0)).toBe(2)
    expect(lerp(2, 4, 1)).toBe(4)
    expect(lerp(2, 4, 0.5)).toBe(3)
  })
  it('smooth', () => {
    expect(smooth(0, 1, -1)).toBe(0)
    expect(smooth(0, 1, 2)).toBe(1)
    expect(smooth(0, 1, 0.5)).toBe(0.5)
    expect(smooth(2, 4, 3)).toBe(0.5)
  })
  it('damp', () => {
    expect(damp(10, 0, 5, 0)).toBe(10)
    expect(damp(10, 0, 1, 1)).toBeCloseTo(10 * Math.exp(-1))
    expect(damp(10, 0, 1000, 1)).toBeCloseTo(0)
  })
})

describe('easing', () => {
  const fns = { easeOut, easeIn, easeInOut, easeOutBack }
  for (const [name, f] of Object.entries(fns)) {
    it(`${name} hits 0 and 1 and clamps`, () => {
      expect(f(0)).toBeCloseTo(0)
      expect(f(1)).toBeCloseTo(1)
      expect(f(-5)).toBeCloseTo(0)
      expect(f(5)).toBeCloseTo(1)
    })
  }
  it('easeOut', () => expect(easeOut(0.5)).toBe(0.875))
  it('easeIn', () => expect(easeIn(0.5)).toBe(0.125))
  it('easeInOut covers both halves', () => {
    expect(easeInOut(0.25)).toBe(4 * 0.25 ** 3)
    expect(easeInOut(0.5)).toBe(0.5)
    expect(easeInOut(0.75)).toBeCloseTo(1 - 4 * 0.25 ** 3)
  })
  it('easeOutBack overshoots', () => {
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map(easeOutBack))).toBeGreaterThan(1)
  })
})

describe('angles', () => {
  it('angDiff takes the short way around', () => {
    expect(angDiff(0, 1)).toBeCloseTo(1)
    expect(angDiff(1, 0)).toBeCloseTo(-1)
    expect(angDiff(0.1, TAU - 0.1)).toBeCloseTo(-0.2)
    expect(angDiff(TAU - 0.1, 0.1)).toBeCloseTo(0.2)
    expect(angDiff(0, PI * 1.5)).toBeCloseTo(-PI / 2)
    expect(angDiff(0, -PI * 1.5)).toBeCloseTo(PI / 2)
  })
  it('angDamp moves toward the target the short way', () => {
    expect(angDamp(0, 1, 1, 0)).toBe(0)
    expect(angDamp(0, 1, 1000, 1)).toBeCloseTo(1)
    expect(angDamp(0.1, TAU - 0.1, 1000, 1)).toBeCloseTo(-0.1)
    expect(angDamp(0, 1, 1, 1)).toBeCloseTo(1 - Math.exp(-1))
  })
})

describe('makeRng', () => {
  const seq = (seed: number, n = 20) => {
    const r = makeRng(seed)
    return Array.from({ length: n }, () => r())
  }
  it('same seed gives the same sequence', () => {
    expect(seq(42)).toEqual(seq(42))
  })
  it('different seeds differ', () => {
    expect(seq(1)).not.toEqual(seq(2))
  })
  it('seed 0 falls back to a non-degenerate seed equal to seed 1', () => {
    expect(seq(0)).toEqual(seq(1))
  })
  it('values stay in [0, 1)', () => {
    for (const v of seq(7, 2000)) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
  it('range, int, pick, sign, chance', () => {
    const r = makeRng(9)
    for (let i = 0; i < 200; i++) {
      const a = r.range(2, 4)
      expect(a).toBeGreaterThanOrEqual(2)
      expect(a).toBeLessThan(4)
      const n = r.int(3, 5)
      expect([3, 4, 5]).toContain(n)
      expect(['a', 'b', 'c']).toContain(r.pick(['a', 'b', 'c']))
      expect([-1, 1]).toContain(r.sign())
    }
    const signs = new Set(Array.from({ length: 100 }, () => r.sign()))
    expect(signs.size).toBe(2)
    expect(r.chance(0)).toBe(false)
    expect(r.chance(1)).toBe(true)
  })
  it('rnd and rr share the module rng', () => {
    const ref = makeRng(0xc1de5)
    expect(rnd()).toBe(ref())
    expect(rr(10, 20)).toBe(10 + 10 * ref())
  })
})

describe('noise', () => {
  const pts: [number, number][] = [
    [0, 0],
    [1.5, 2.5],
    [-3.2, 7.7],
    [100.1, -50.9],
  ]
  it('h2 is deterministic and in [0, 1)', () => {
    for (const [x, y] of pts) {
      const v = h2(x, y, 3)
      expect(h2(x, y, 3)).toBe(v)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
    expect(h2(1, 2, 3)).not.toBe(h2(1, 2, 4))
  })
  it('vnoise is deterministic and in [0, 1]', () => {
    for (const [x, y] of pts) {
      const v = vnoise(x, y)
      expect(vnoise(x, y, 0)).toBe(v)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
    expect(vnoise(2, 3, 5)).toBe(h2(2, 3, 5))
  })
  it('fbm is deterministic and in [0, 1]', () => {
    for (const [x, y] of pts) {
      const v = fbm(x, y)
      expect(fbm(x, y, 0, 4)).toBe(v)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
    expect(fbm(1.3, 2.3, 0, 2)).not.toBe(fbm(1.3, 2.3, 0, 6))
  })
  it('pfbm is deterministic, in [0, 1] and tiles', () => {
    for (const [x, y] of pts) {
      const v = pfbm(x, y, 4)
      expect(pfbm(x, y, 4, 0, 3)).toBe(v)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
    expect(pfbm(0.7, 1.1, 4)).toBeCloseTo(pfbm(4.7, 1.1, 4))
    expect(pfbm(0.7, 1.1, 4)).toBeCloseTo(pfbm(0.7, 5.1, 4))
    expect(pfbm(-0.3, 0.2, 4)).toBeCloseTo(pfbm(3.7, 0.2, 4))
  })
  it('n1 is deterministic and in [-1, 1]', () => {
    for (let t = -5; t < 5; t += 0.37) {
      const v = n1(t, 2)
      expect(n1(t, 2)).toBe(v)
      expect(v).toBeGreaterThanOrEqual(-1)
      expect(v).toBeLessThanOrEqual(1)
    }
    expect(n1(0.5)).toBe(n1(0.5, 0))
  })
})

describe('colors', () => {
  it('C converts hex with a multiplier', () => {
    expect(C(0xff0000)).toEqual([1, 0, 0])
    const [r, g, b] = C(0xffffff, 0.5)
    expect(r).toBeCloseTo(0.5)
    expect(g).toBeCloseTo(0.5)
    expect(b).toBeCloseTo(0.5)
  })
  it('mixC and mulC', () => {
    expect(mixC([0, 0, 0], [1, 2, 4], 0.5)).toEqual([0.5, 1, 2])
    expect(mulC([1, 2, 3], 2)).toEqual([2, 4, 6])
  })
})

describe('geometry and arrays', () => {
  it('dist2', () => {
    expect(dist2(0, 0, 3, 4)).toBe(25)
    expect(dist2(1, 1, 1, 1)).toBe(0)
  })
  it('swapRemove from the middle moves the last item in', () => {
    const a = [1, 2, 3, 4]
    swapRemove(a, 1)
    expect(a).toEqual([1, 4, 3])
  })
  it('swapRemove of the last item just pops', () => {
    const a = [1, 2, 3]
    swapRemove(a, 2)
    expect(a).toEqual([1, 2])
  })
})

describe('HASH and isDesktop', () => {
  afterEach(() => {
    vi.resetModules()
  })
  const load = async (hash: string, mm?: unknown) => {
    vi.resetModules()
    vi.stubGlobal('location', { hash })
    if (mm !== undefined) vi.stubGlobal('matchMedia', mm)
    return import('./00-util')
  }

  it('parses flags, bare keys and encoded values', async () => {
    const m = await load('#a=1&b&c=x%20y')
    expect(m.HASH).toEqual({ a: '1', b: '1', c: 'x y' })
  })
  it('skips empty pairs and handles an empty hash', async () => {
    expect((await load('#a=1&&b=2&')).HASH).toEqual({ a: '1', b: '2' })
    expect((await load('')).HASH).toEqual({})
  })
  it('is empty when location throws', async () => {
    vi.resetModules()
    vi.stubGlobal('location', {
      get hash(): string {
        throw new Error('no hash')
      },
    })
    const m = await import('./00-util')
    expect(m.HASH).toEqual({})
  })
  it('swallows a bad escape', async () => {
    const m = await load('#a=1&b=%E0%A4%A')
    expect(m.HASH).toEqual({ a: '1' })
  })

  it('desk=0 forces mobile, desk=1 forces desktop', async () => {
    const yes = { matches: true, addEventListener() {} }
    expect((await load('#desk=0', () => yes)).isDesktop()).toBe(false)
    expect((await load('#desk=1', () => ({ ...yes, matches: false }))).isDesktop()).toBe(true)
  })
  it('follows matchMedia when no flag is set', async () => {
    expect((await load('', () => ({ matches: true, addEventListener() {} }))).isDesktop()).toBe(
      true,
    )
    expect((await load('', () => ({ matches: false, addEventListener() {} }))).isDesktop()).toBe(
      false,
    )
  })
  it('is false when matchMedia is missing', async () => {
    vi.resetModules()
    vi.stubGlobal('location', { hash: '' })
    vi.stubGlobal('matchMedia', undefined)
    expect((await import('./00-util')).isDesktop()).toBe(false)
  })
  it('works with a media query list that has no addEventListener', async () => {
    expect((await load('', () => ({ matches: true }))).isDesktop()).toBe(true)
  })
  it('updates on change and calls the handler', async () => {
    let listener: ((e: { matches: boolean }) => void) | undefined
    const mm = () => ({
      matches: false,
      addEventListener: (_t: string, fn: (e: { matches: boolean }) => void) => {
        listener = fn
      },
    })
    const m = await load('', mm)
    // a change before any handler is set must not throw
    listener!({ matches: true })
    expect(m.isDesktop()).toBe(true)
    const handler = vi.fn<() => void>()
    m.setDesktopChangeHandler(handler)
    listener!({ matches: false })
    expect(m.isDesktop()).toBe(false)
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
