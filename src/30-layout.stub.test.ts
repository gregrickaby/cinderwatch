import { describe, expect, it, vi } from 'vitest'
import type * as Util from './00-util'

// Drives genLayout with rngs that real seeds never produce, to reach its
// rejection and null paths.
const state = vi.hoisted(() => ({ mode: 'const' as 'const' | 'wide', pad: 3 }))

vi.mock('./00-util', async (orig) => {
  const m = await orig<typeof Util>()
  return {
    ...m,
    makeRng: (seed: number) => {
      const r = m.makeRng(seed)
      if (state.mode === 'const') {
        const f = () => 0.5
        f.range = (a: number, b: number) => (a + b) / 2
        f.int = (a: number) => a
        f.pick = <T>(arr: T[]) => arr[0]!
        f.sign = () => 1
        f.chance = () => true
        return f
      }
      const f = () => r()
      f.range = (a: number, b: number) => r.range(a - state.pad, b + state.pad)
      f.int = r.int
      f.pick = r.pick
      f.sign = r.sign
      f.chance = r.chance
      return f
    },
  }
})

import { genLayout } from './30-layout'

describe('genLayout with stubbed rngs', () => {
  it('returns null when no attempt yields a road', () => {
    state.mode = 'const'
    expect(genLayout(1)).toBeNull()
  })

  it('coverage: reaches the back-edge pad skip (pad 3, seed 1, tuned to the current rng draws)', () => {
    state.mode = 'wide'
    state.pad = 3
    const l = genLayout(1)
    expect(l).not.toBeNull()
    expect(l!.pads.every((p) => p.z >= -12.6)).toBe(true)
  })

  it('coverage: reaches the gate-area road rejections (pad 6, seeds 1 and 27, tuned to the current rng draws)', () => {
    state.mode = 'wide'
    state.pad = 6
    for (const seed of [1, 27]) {
      const l = genLayout(seed)
      expect(l).not.toBeNull()
      expect(l!.pts.every(([x, z]) => z >= -11.6 && x >= -17.7)).toBe(true)
    }
  })
})
