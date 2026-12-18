import { describe, expect, it } from 'vitest'
import {
  FADE_LEN,
  HORIZON,
  SONGS,
  STING_BOOM_AT,
  STING_HITS,
  STING_LEN,
  STING_SWELL,
  due,
  fadeGain,
  stepLen,
  stingPending,
} from './screen-music'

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

describe('sting', () => {
  it('is three drum hits about 0.35 s apart, the last the biggest', () => {
    expect(STING_HITS.length).toBe(3)
    for (let i = 1; i < STING_HITS.length; i++) {
      expect(STING_HITS[i]!.at - STING_HITS[i - 1]!.at).toBeCloseTo(0.35)
      expect(STING_HITS[i]!.vel).toBeGreaterThan(STING_HITS[i - 1]!.vel)
    }
  })
  it('fits in two seconds with the boom on the last hit', () => {
    expect(STING_BOOM_AT).toBe(STING_HITS[2]!.at)
    expect(STING_SWELL.at + STING_SWELL.len).toBeLessThanOrEqual(STING_LEN)
    expect(STING_LEN).toBeLessThanOrEqual(2)
  })
  it('waits for the context for one second at most', () => {
    expect(stingPending(-1, 0)).toBe(false)
    expect(stingPending(5, 5.5)).toBe(true)
    expect(stingPending(5, 6.5)).toBe(false)
  })
})
