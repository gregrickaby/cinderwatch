import { describe, expect, it } from 'vitest'
import { FADE_LEN, HORIZON, SONGS, due, fadeGain, stepLen } from './screen-music'

describe('stepLen', () => {
  it('is an eighth note', () => {
    expect(stepLen(120)).toBeCloseTo(0.25)
    expect(stepLen(72)).toBeCloseTo(60 / 72 / 2)
  })
})

describe('songs', () => {
  it('differ in tempo and length', () => {
    expect(SONGS.start.bpm).toBe(72)
    expect(SONGS.cleared.bpm).toBe(84)
    expect(SONGS.start.steps).toBe(128)
    expect(SONGS.cleared.steps).toBe(64)
  })
  it('keep every note inside the loop', () => {
    for (const s of Object.values(SONGS))
      for (const n of s.notes) {
        expect(n.at).toBeGreaterThanOrEqual(0)
        expect(n.at).toBeLessThan(s.steps)
      }
  })
  it('end the cleared song on a major third', () => {
    const last = SONGS.cleared.notes.filter((n) => n.voice === 'pad' && n.at === 48)
    expect(last.map((n) => n.note)).toContain(54)
  })
})

describe('due', () => {
  const song = SONGS.start
  it('schedules only events inside the window', () => {
    const r = due(song, 10, 0, 10, HORIZON)
    expect(r.events.length).toBeGreaterThan(0)
    for (const e of r.events) {
      expect(e.time).toBeGreaterThanOrEqual(10)
      expect(e.time).toBeLessThan(10 + HORIZON)
    }
  })
  it('never schedules a step twice', () => {
    let next = 0
    const seen = new Set<string>()
    for (let now = 0; now < 30; now += 0.05) {
      const r = due(song, 0, next, now, HORIZON)
      next = r.next
      for (const e of r.events) {
        const k = e.step + e.voice + e.note
        expect(seen.has(k)).toBe(false)
        seen.add(k)
      }
    }
  })
  it('spaces steps exactly by the tempo', () => {
    const r = due(song, 0, 0, 0, 5),
      drums = r.events.filter((e) => e.voice === 'drum' && e.step < 8)
    expect(drums[1]!.time - drums[0]!.time).toBeCloseTo(4 * stepLen(72))
  })
  it('wraps at the end of the loop', () => {
    const len = stepLen(song.bpm),
      r = due(song, 0, song.steps, song.steps * len, 0.1)
    expect(r.events.some((e) => e.voice === 'drum' && e.step === song.steps)).toBe(true)
  })
  it('skips steps already late and moves on', () => {
    const r = due(song, 0, 0, 20, HORIZON)
    expect(r.events.every((e) => e.time >= 20)).toBe(true)
    expect(r.next).toBeGreaterThan(40)
  })
})

describe('fadeGain', () => {
  it('is 1 before, 0 at the end and falls monotonically', () => {
    expect(fadeGain(0, 5, FADE_LEN)).toBe(1)
    expect(fadeGain(5, 5, FADE_LEN)).toBe(1)
    expect(fadeGain(5 + FADE_LEN, 5, FADE_LEN)).toBe(0)
    expect(fadeGain(99, 5, FADE_LEN)).toBe(0)
    let prev = 1
    for (let t = 5; t <= 7; t += 0.05) {
      const g = fadeGain(t, 5, FADE_LEN)
      expect(g).toBeLessThanOrEqual(prev)
      expect(g).toBeGreaterThanOrEqual(0)
      prev = g
    }
  })
  it('cuts at once with no length', () => {
    expect(fadeGain(5.1, 5, 0)).toBe(0)
    expect(fadeGain(4.9, 5, 0)).toBe(1)
  })
})
