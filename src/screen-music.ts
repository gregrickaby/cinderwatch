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

export type StingVoice = 'kick' | 'snare' | 'accent'

export interface StingHit {
  at: number
  voice: StingVoice
  vel: number
}

export const STING_HITS: StingHit[] = [
  { at: 0, voice: 'kick', vel: 0.7 },
  { at: 0.44, voice: 'kick', vel: 0.85 },
  { at: 0.88, voice: 'kick', vel: 1.2 },
  { at: 0.88, voice: 'accent', vel: 0.55 },
]
export const STING_LEN = 1.45
const ROLL_FROM = 0.04,
  ROLL_STEP = 0.04,
  ROLL_STROKES = 14

// Fast snare strokes that build from soft to full before the last kick.
export function stingRoll(rng: () => number): StingHit[] {
  const out: StingHit[] = []
  for (let i = 0; i < ROLL_STROKES; i++)
    out.push({
      at: ROLL_FROM + i * ROLL_STEP + (rng() - 0.5) * 0.008,
      voice: 'snare',
      vel: 0.19 + (0.81 * i) / (ROLL_STROKES - 1),
    })
  return out
}
export const STING_WAIT = 1
export type SampleState = 'decoded' | 'pending' | 'fallback'

// The recorded sting plays only once decoded; until then, or if decoding failed, the generated one does.
export function stingSource(sample: SampleState): 'sample' | 'synth' {
  return sample === 'decoded' ? 'sample' : 'synth'
}
export const SONG_LEVEL: Record<MusicKind, number> = { start: 0.375, cleared: 0.25 }

export function stingPending(asked: number, now: number): boolean {
  return asked >= 0 && now - asked <= STING_WAIT
}

export interface CrackleEvent {
  time: number
  kind: 'pop' | 'snap'
  freq: number
  q: number
  gain: number
  pan: number
  len: number
}

export interface CrackleState {
  t: number
  burstEnd: number
  nextBurst: number
}

export const CRACKLE_GAP = 0.12
export const CRACKLE_DENSITY: Record<MusicKind, number> = { start: 1, cleared: 1.6 }

export function newCrackle(t0: number): CrackleState {
  return { t: t0, burstEnd: t0, nextBurst: t0 + 0.3 }
}

// Poisson pops (exponential gaps) inside bursts 0.5 to 1.5 s long, a burst every 1 to 3 s.
export function crackleEvents(
  now: number,
  horizon: number,
  rng: () => number,
  density: number,
  st: CrackleState,
): CrackleEvent[] {
  const out: CrackleEvent[] = [],
    mean = CRACKLE_GAP / density
  while (st.t < now + horizon) {
    if (st.t >= st.burstEnd) {
      st.t = Math.max(st.t, st.nextBurst)
      st.burstEnd = st.t + 0.5 + rng()
      st.nextBurst = st.burstEnd + 1 + 2 * rng()
      if (st.t >= now + horizon) break
    }
    if (st.t >= now) {
      const snap = rng() < 0.05
      out.push({
        time: st.t,
        kind: snap ? 'snap' : 'pop',
        freq: 2000 + 4000 * rng(),
        q: 0.7 + 3.3 * rng(),
        gain: snap ? 0.8 + 0.2 * rng() : 0.2 + 0.6 * rng(),
        pan: 1.6 * rng() - 0.8,
        len: snap ? 0.02 + 0.005 * rng() : 0.005 + 0.02 * rng(),
      })
    }
    st.t += -Math.log(1 - rng()) * mean
  }
  return out
}

export const RESUME_LEN = 0.3

export type ScreenAction = 'none' | 'start' | 'fade' | 'resume'

// What the audio layer does for the song asked for now: a new song is built only when the kind changes; the same song during its fade ramps back up.
export function screenAction(
  cur: { kind: MusicKind; fading: boolean } | null,
  want: MusicKind | null,
): ScreenAction {
  if (want) {
    if (!cur || cur.kind !== want) return 'start'
    return cur.fading ? 'resume' : 'none'
  }
  return cur && !cur.fading ? 'fade' : 'none'
}
