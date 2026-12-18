export type MusicKind = 'start' | 'cleared'
export type VoiceName = 'drone' | 'pad' | 'drum' | 'bell' | 'horn' | 'rumble'

export interface Note {
  at: number
  voice: VoiceName
  note: number
  len: number
  vel: number
}

export interface Song {
  bpm: number
  steps: number
  notes: Note[]
}

export interface ScreenEvent {
  step: number
  time: number
  voice: VoiceName
  note: number
  dur: number
  vel: number
}

export const FADE_LEN = 1.2
export const HORIZON = 0.25
const PER_BAR = 8

export function stepLen(bpm: number): number {
  return 60 / bpm / 2
}

export function fadeGain(t: number, fadeStart: number, fadeLen: number): number {
  if (t <= fadeStart) return 1
  if (fadeLen <= 0 || t >= fadeStart + fadeLen) return 0
  return 1 - (t - fadeStart) / fadeLen
}

function bars(song: Note[], from: number, n: number, f: (bar: number) => Note[]) {
  for (let b = from; b < from + n; b++) song.push(...f(b))
}

function startSong(): Song {
  const notes: Note[] = []
  const roots = [38, 39, 38, 34]
  roots.forEach((r, i) => {
    notes.push({ at: i * 32, voice: 'drone', note: r, len: 32, vel: 1 })
    notes.push({ at: i * 32 + 24, voice: 'rumble', note: r, len: 8, vel: 1 })
  })
  bars(notes, 0, 16, (b) => {
    const at = b * PER_BAR
    return [
      { at, voice: 'drum', note: 0, len: 2, vel: 1 },
      { at: at + 4, voice: 'drum', note: 0, len: 2, vel: 0.8 },
      { at: at + 7, voice: 'drum', note: 0, len: 1, vel: 0.25 },
    ]
  })
  const motif: [number, number][] = [
    [0, 74],
    [6, 75],
    [8, 74],
    [16, 77],
    [22, 75],
    [24, 74],
    [30, 69],
  ]
  for (let p = 0; p < 4; p++)
    for (const [s, m] of motif)
      notes.push({ at: p * 32 + s, voice: 'bell', note: m, len: 4, vel: 1 })
  return { bpm: 72, steps: 16 * PER_BAR, notes }
}

function clearedSong(): Song {
  const notes: Note[] = []
  notes.push({ at: 0, voice: 'drone', note: 38, len: 32, vel: 1 })
  notes.push({ at: 32, voice: 'drone', note: 34, len: 16, vel: 1 })
  notes.push({ at: 48, voice: 'drone', note: 38, len: 16, vel: 1 })
  for (const n of [50, 53, 57]) notes.push({ at: 0, voice: 'pad', note: n, len: 32, vel: 1 })
  for (const n of [46, 50, 53]) notes.push({ at: 32, voice: 'pad', note: n, len: 16, vel: 1 })
  for (const n of [50, 54, 57]) notes.push({ at: 48, voice: 'pad', note: n, len: 16, vel: 1 })
  const horn: [number, number, number][] = [
    [0, 62, 3],
    [4, 65, 3],
    [6, 69, 2],
    [8, 74, 7],
    [32, 62, 3],
    [36, 65, 3],
    [38, 70, 2],
    [40, 69, 4],
    [48, 69, 4],
    [52, 66, 4],
    [56, 74, 8],
  ]
  for (const [at, m, len] of horn) notes.push({ at, voice: 'horn', note: m, len, vel: 1 })
  bars(notes, 0, 8, (b) => {
    const at = b * PER_BAR,
      out: Note[] = [{ at, voice: 'drum', note: 0, len: 2, vel: 1 }]
    if (b % 2) out.push({ at: at + 4, voice: 'drum', note: 0, len: 2, vel: 0.6 })
    return out
  })
  return { bpm: 84, steps: 8 * PER_BAR, notes }
}

export const SONGS: Record<MusicKind, Song> = { start: startSong(), cleared: clearedSong() }

export function due(
  song: Song,
  t0: number,
  next: number,
  now: number,
  horizon: number,
): { events: ScreenEvent[]; next: number } {
  const len = stepLen(song.bpm),
    events: ScreenEvent[] = []
  let n = next
  while (t0 + n * len < now + horizon) {
    const time = t0 + n * len
    if (time >= now) {
      const s = n % song.steps
      for (const e of song.notes)
        if (e.at === s)
          events.push({
            step: n,
            time,
            voice: e.voice,
            note: e.note,
            dur: e.len * len,
            vel: e.vel,
          })
    }
    n++
  }
  return { events, next: n }
}

export interface StingHit {
  at: number
  vel: number
}

export const STING_HITS: StingHit[] = [
  { at: 0, vel: 0.55 },
  { at: 0.35, vel: 0.75 },
  { at: 0.7, vel: 1.15 },
]
export const STING_SWELL = { at: 0.2, len: 1.5, note: 38, peak: 0.3 }
export const STING_BOOM_AT = 0.7
export const STING_LEN = 2
export const STING_WAIT = 1

export function stingPending(asked: number, now: number): boolean {
  return asked >= 0 && now - asked <= STING_WAIT
}
