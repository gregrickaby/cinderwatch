import { REWARD_KEYS, type Rewards } from './rewards'

/** The run saved at the start of a battlefield. */
export interface RunSave {
  level: number
  boardSeed: number
  boardIndex: number
  biomeStart: number
  press: number
  run: number
  cleared: number
  /** Missing from a run saved before there were rewards. */
  rewards?: Rewards
}

export type SaveStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const SAVE_KEY = 'cinderwatch.run'
export const SAVE_VERSION = 1

interface Stored extends RunSave {
  used: boolean
}

const MANY = 1e6
const MAX_LEVEL = 999
// The game keeps press between 0.6 and 2.5.
const MAX_PRESS = 3
const WAVES_PER_BATTLEFIELD = 7
const MAX_REWARD = 999

// Lowest and highest value of each whole-number field. A land is one of five, less the board index.
const WHOLE: [Exclude<keyof RunSave, 'rewards'>, number, number][] = [
  ['level', 1, MAX_LEVEL],
  ['boardSeed', 1, MANY],
  ['boardIndex', 0, MANY],
  ['biomeStart', -MANY, 4],
  ['run', 1, MANY],
  ['cleared', 0, WAVES_PER_BATTLEFIELD * MAX_LEVEL],
]

/** Pages that pick their own battlefield, or show no screens, leave the save alone. */
export function savingOn(screens: boolean, flags: Record<string, string>): boolean {
  return (
    screens &&
    ['seed', 'level', 'board', 'biome', 'k', 'rewards'].every((k) => flags[k] === undefined)
  )
}

function parseRewards(found: unknown): Rewards | null {
  const d: Record<string, unknown> = Object(found),
    out = {} as Rewards
  for (const key of REWARD_KEYS) {
    const n = d[key] as number
    if (!Number.isInteger(n) || n < 0 || n > MAX_REWARD) return null
    out[key] = n
  }
  return out
}

function parse(text: string): Stored | null {
  let d: Record<string, unknown>
  try {
    d = Object(JSON.parse(text))
  } catch {
    return null
  }
  if (d.v !== SAVE_VERSION || typeof d.used !== 'boolean') return null
  const press = d.press
  if (typeof press !== 'number' || !(press > 0 && press <= MAX_PRESS)) return null
  const out = { press, used: d.used } as Stored
  for (const [key, min, max] of WHOLE) {
    const n = d[key] as number
    if (!Number.isInteger(n) || n < min || n > max) return null
    out[key] = n
  }
  if (d.rewards !== undefined) {
    const rewards = parseRewards(d.rewards)
    if (!rewards) return null
    out.rewards = rewards
  }
  return out.cleared <= WAVES_PER_BATTLEFIELD * out.level ? out : null
}

function load(store: SaveStore): Stored | null {
  try {
    const text = store.getItem(SAVE_KEY)
    if (text === null) return null
    const found = parse(text)
    if (!found) store.removeItem(SAVE_KEY)
    return found
  } catch {
    return null
  }
}

function write(store: SaveStore, data: Stored): boolean {
  try {
    store.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, ...data }))
    return true
  } catch {
    return false
  }
}

function sameBattlefield(a: RunSave, b: RunSave): boolean {
  const keys = ['level', 'boardSeed', 'boardIndex', 'biomeStart', 'run'] as const
  return keys.every((k) => a[k] === b[k])
}

export function saveRun(store: SaveStore, run: RunSave): void {
  try {
    store.getItem(SAVE_KEY)
  } catch {
    return
  }
  const old = load(store)
  if (old?.used && sameBattlefield(old, run)) return
  write(store, { ...run, used: false })
}

/** The save that can be continued, or null. A bad one is deleted. */
export function readSave(store: SaveStore): RunSave | null {
  const found = load(store)
  if (!found || found.used) return null
  const { used: _, ...run } = found
  return run
}

/** Marks the save used before handing it out, so one battlefield is continued once. */
export function continueRun(store: SaveStore): RunSave | null {
  const run = readSave(store)
  return run && write(store, { ...run, used: true }) ? run : null
}

export function clearSave(store: SaveStore): void {
  try {
    store.removeItem(SAVE_KEY)
  } catch {}
}
