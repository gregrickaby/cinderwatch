import { describe, expect, it } from 'vitest'
import { BH, PATH_STEP, genLayout } from './30-layout'

const seeds = Array.from({ length: 50 }, (_, i) => i + 1)
const layouts = seeds.map((s) => genLayout(s))

describe('genLayout', () => {
  it('is deterministic', () => {
    for (const s of [1, 2, 3]) expect(genLayout(s)).toEqual(genLayout(s))
  })

  it('differs between seeds', () => {
    expect(layouts[0]).not.toEqual(layouts[1])
  })

  it('produces a layout for seeds 1-50', () => {
    layouts.forEach((l, i) => expect(l, `seed ${seeds[i]}`).not.toBeNull())
  })

  it('road: starts at the cave, ends at the gate, length matches the points', () => {
    for (const l of layouts) {
      const { pts, L, cave, gate, kx } = l!
      expect(L).toBeGreaterThanOrEqual(58)
      expect(L).toBeLessThanOrEqual(92)
      expect(L).toBeCloseTo((pts.length - 1) * PATH_STEP)
      expect(cave.x).toBe(-14.6)
      expect(pts[0]![0]).toBeCloseTo(-17.6)
      expect(pts[0]![1]).toBeCloseTo(cave.z)
      expect(gate).toEqual({ x: kx, z: -11.4 })
      expect(pts[pts.length - 1]).toEqual([kx, -11.4])
      expect(l!.mirrored).toBe(false)
    }
  })

  it('road: points stay inside the build bounds', () => {
    for (const l of layouts) {
      for (const [x, z] of l!.pts) {
        expect(x).toBeLessThanOrEqual(15.3)
        expect(z).toBeLessThanOrEqual(15.3)
        expect(z).toBeGreaterThanOrEqual(-11.6)
        expect(x + z).toBeLessThanOrEqual(26)
      }
    }
  })

  it('pads: 8 to 11, sorted along the road, spaced, inside the field', () => {
    for (const l of layouts) {
      const { pads, L } = l!
      expect(pads.length).toBeGreaterThanOrEqual(8)
      expect(pads.length).toBeLessThanOrEqual(11)
      for (const p of pads) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(BH - 2.4)
        expect(Math.abs(p.z)).toBeLessThanOrEqual(BH - 2.4)
        expect(p.x).toBeGreaterThanOrEqual(-11.2)
        expect(p.z).toBeGreaterThanOrEqual(-12.6)
        expect(p.s).toBeGreaterThanOrEqual(7.5)
        expect(p.s).toBeLessThan(L - 3.5)
        expect([-1, 1]).toContain(p.side)
        expect(p.cov).toBeGreaterThan(0)
      }
      for (const [i, p] of pads.slice(1).entries()) expect(p.s).toBeGreaterThanOrEqual(pads[i]!.s)
      for (const [i, p] of pads.entries())
        for (const q of pads.slice(i + 1))
          expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(4.6)
    }
  })

  it('stream: crosses the road once, away from both ends', () => {
    for (const l of layouts) {
      const { cross, stream, L } = l!
      expect(stream.length).toBeGreaterThanOrEqual(20)
      expect(cross.s).toBeGreaterThanOrEqual(9)
      expect(cross.s).toBeLessThanOrEqual(L - 9)
      expect(cross.rel).toBeGreaterThanOrEqual(1.0)
      expect(cross.rel).toBeLessThanOrEqual(Math.PI / 2)
      expect(typeof l!.streamFront).toBe('boolean')
    }
  })
})
