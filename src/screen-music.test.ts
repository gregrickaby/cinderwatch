import { describe, expect, it } from 'vitest'
import {
  CRACKLE_DENSITY,
  CRACKLE_GAP,
  FADE_LEN,
  HORIZON,
  SONGS,
  SONG_LEVEL,
  STING_HITS,
  STING_LEN,
  stingRoll,
  crackleEvents,
  due,
  fadeGain,
  newCrackle,
  stepLen,
  stingPending,
  stingSource,
  screenAction,
  type CrackleEvent,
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

describe('stingSource', () => {
  it('plays the recording once it is decoded, else the generated sting', () => {
    expect(stingSource('decoded')).toBe('sample')
    expect(stingSource('pending')).toBe('synth')
    expect(stingSource('fallback')).toBe('synth')
  })
})

describe('sting', () => {
  it('keeps the march: three even kicks, the last one the loudest', () => {
    const kicks = STING_HITS.filter((h) => h.voice === 'kick')
    expect(kicks.length).toBe(3)
    const gap = kicks[1]!.at - kicks[0]!.at
    expect(kicks[2]!.at - kicks[1]!.at).toBeCloseTo(gap)
    expect(kicks[1]!.vel).toBeGreaterThan(kicks[0]!.vel)
    expect(kicks[2]!.vel).toBeGreaterThan(kicks[1]!.vel)
  })
  it('rolls a snare up to the last kick, then lands one accent with a long tail', () => {
    const roll = stingRoll(seeded(1)),
      accent = STING_HITS.filter((h) => h.voice === 'accent')
    expect(roll.length).toBeGreaterThanOrEqual(12)
    expect(roll[0]!.at).toBeGreaterThanOrEqual(0.03)
    expect(roll[roll.length - 1]!.at).toBeLessThanOrEqual(0.62)
    for (let i = 1; i < roll.length; i++) {
      const gap = roll[i]!.at - roll[i - 1]!.at
      expect(gap).toBeGreaterThanOrEqual(0.03)
      expect(gap).toBeLessThanOrEqual(0.055)
    }
    expect(roll[0]!.vel).toBeCloseTo(0.19, 1)
    expect(roll[roll.length - 1]!.vel).toBeCloseTo(1, 1)
    for (let i = 1; i < roll.length; i++) expect(roll[i]!.vel).toBeGreaterThan(roll[i - 1]!.vel)
    expect(accent.length).toBe(1)
    expect(accent[0]!.at).toBeGreaterThan(0.75)
    expect(accent[0]!.at).toBeLessThan(0.95)
    expect(accent[0]!.vel).toBeCloseTo(0.55, 1)
    expect(accent[0]!.at).toBe(STING_HITS.filter((h) => h.voice === 'kick')[2]!.at)
  })
  it('is deterministic for a seeded rng and lasts about 1.4 to 1.5 s', () => {
    expect(stingRoll(seeded(4))).toEqual(stingRoll(seeded(4)))
    expect(stingRoll(seeded(4))).not.toEqual(stingRoll(seeded(5)))
    expect(STING_LEN).toBeGreaterThanOrEqual(1.4)
    expect(STING_LEN).toBeLessThanOrEqual(1.5)
    for (const h of [...STING_HITS, ...stingRoll(seeded(2))]) expect(h.at).toBeLessThan(STING_LEN)
  })
  it('plays the start song 50% louder than the cleared song', () => {
    expect(SONG_LEVEL.start / SONG_LEVEL.cleared).toBeCloseTo(1.5)
  })
  it('waits for the context for one second at most', () => {
    expect(stingPending(-1, 0)).toBe(false)
    expect(stingPending(5, 5.5)).toBe(true)
    expect(stingPending(5, 6.5)).toBe(false)
  })
})

function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function run(kind: 'start' | 'cleared', seconds: number, seed = 1): CrackleEvent[] {
  const rng = seeded(seed),
    st = newCrackle(0),
    out: CrackleEvent[] = []
  for (let now = 0; now < seconds; now += 0.05)
    out.push(...crackleEvents(now, HORIZON, rng, CRACKLE_DENSITY[kind], st))
  return out
}

describe('crackleEvents', () => {
  it('schedules only events inside the window', () => {
    const st = newCrackle(10),
      ev = crackleEvents(10, 3, seeded(2), 1, st)
    expect(ev.length).toBeGreaterThan(0)
    for (const e of ev) {
      expect(e.time).toBeGreaterThanOrEqual(10)
      expect(e.time).toBeLessThan(13)
    }
  })
  it('averages near the mean gap inside bursts', () => {
    const ev = run('start', 600),
      gaps: number[] = []
    for (let i = 1; i < ev.length; i++) {
      const g = ev[i]!.time - ev[i - 1]!.time
      if (g < 0.8) gaps.push(g)
    }
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
    expect(mean).toBeGreaterThan(CRACKLE_GAP * 0.75)
    expect(mean).toBeLessThan(CRACKLE_GAP * 1.1)
  })
  it('clusters pops into bursts with quiet gaps between', () => {
    const ev = run('start', 120),
      long = ev.filter((e, i) => i > 0 && e.time - ev[i - 1]!.time > 0.8)
    expect(long.length).toBeGreaterThan(10)
    expect(long.length).toBeLessThan(ev.length / 3)
  })
  it('never repeats an event across consecutive windows', () => {
    const ev = run('cleared', 60),
      seen = new Set(ev.map((e) => e.time))
    expect(seen.size).toBe(ev.length)
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.time).toBeGreaterThan(ev[i - 1]!.time)
  })
  it('keeps every field in bounds and makes some snaps', () => {
    const ev = run('start', 300)
    for (const e of ev) {
      expect(e.freq).toBeGreaterThanOrEqual(2000)
      expect(e.freq).toBeLessThanOrEqual(6000)
      expect(e.q).toBeGreaterThanOrEqual(0.7)
      expect(e.q).toBeLessThanOrEqual(4)
      expect(e.gain).toBeGreaterThan(0)
      expect(e.gain).toBeLessThanOrEqual(1)
      expect(Math.abs(e.pan)).toBeLessThanOrEqual(0.8)
      expect(e.len).toBeGreaterThanOrEqual(0.005)
      expect(e.len).toBeLessThanOrEqual(0.025)
    }
    expect(ev.some((e) => e.kind === 'snap')).toBe(true)
    expect(ev.some((e) => e.kind === 'pop')).toBe(true)
  })
  it('is deterministic for a seeded rng', () => {
    expect(run('start', 30, 7)).toEqual(run('start', 30, 7))
    expect(run('start', 30, 7)).not.toEqual(run('start', 30, 8))
  })
  it('is denser in the cleared song', () => {
    expect(run('cleared', 300).length).toBeGreaterThan(run('start', 300).length * 1.3)
  })
})

describe('screenAction', () => {
  it('builds a song when none plays or the kind changes', () => {
    expect(screenAction(null, 'start')).toBe('start')
    expect(screenAction({ kind: 'start', fading: false }, 'cleared')).toBe('start')
    expect(screenAction({ kind: 'start', fading: true }, 'cleared')).toBe('start')
  })
  it('leaves the same playing song alone and ramps a fading one back up', () => {
    expect(screenAction({ kind: 'start', fading: false }, 'start')).toBe('none')
    expect(screenAction({ kind: 'start', fading: true }, 'start')).toBe('resume')
  })
  it('fades once when nothing is wanted', () => {
    expect(screenAction({ kind: 'start', fading: false }, null)).toBe('fade')
    expect(screenAction({ kind: 'start', fading: true }, null)).toBe('none')
    expect(screenAction(null, null)).toBe('none')
  })
})
