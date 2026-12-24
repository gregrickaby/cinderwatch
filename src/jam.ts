// Sappers and gargoyles jam one tower for a few seconds, after a warning.

export interface JamTower {
  kind: string
  x: number
  z: number
  alive: boolean
  state: string
}

export interface JamMonster {
  type: string
  x: number
  z: number
  jamTried?: boolean
}

export interface JamState<T extends JamTower = JamTower, M extends JamMonster = JamMonster> {
  /** The tower under warning, who warned, and the seconds left. */
  target: T | null
  source: M | null
  warn: number
  /** The tower jammed now and the seconds left. */
  jammed: T | null
  time: number
  /** The last tower a jam landed on. */
  last: T | null
  /** Warnings started and jams landed by monster type, for balance runs. resetJam keeps them. */
  tally: Record<Jammer, { warnings: number; jams: number }>
}

type Jammer = 'bomber' | 'gargoyle'

export const JAM = {
  /** The first battlefield with jams, counted from 0. */
  level: 2,
  warn: 2,
  time: 3,
  reach: { bomber: 3.2, gargoyle: 4 } satisfies Record<Jammer, number>,
}

const JAMMABLE = ['archer', 'bombard', 'spire']

export function newJam<
  T extends JamTower = JamTower,
  M extends JamMonster = JamMonster,
>(): JamState<T, M> {
  const tally = { bomber: { warnings: 0, jams: 0 }, gargoyle: { warnings: 0, jams: 0 } }
  return { target: null, source: null, warn: 0, jammed: null, time: 0, last: null, tally }
}

export function resetJam<T extends JamTower, M extends JamMonster>(jam: JamState<T, M>): void {
  Object.assign(jam, newJam<T, M>(), { tally: jam.tally })
}

export function isJammer(type: string): type is Jammer {
  return type === 'bomber' || type === 'gargoyle'
}

function cancelWarning<T extends JamTower, M extends JamMonster>(jam: JamState<T, M>) {
  jam.target = null
  jam.source = null
  jam.warn = 0
}

function endJam<T extends JamTower, M extends JamMonster>(jam: JamState<T, M>) {
  jam.jammed = null
  jam.time = 0
}

function nearestTower<T extends JamTower>(
  m: JamMonster,
  towers: readonly T[],
  reach: number,
  skip: T | null,
): T | null {
  let best: T | null = null,
    bestDist = reach
  for (const t of towers) {
    if (t === skip || !t.alive || t.state !== 'active' || !JAMMABLE.includes(t.kind)) continue
    const dist = Math.hypot(t.x - m.x, t.z - m.z)
    if (dist <= bestDist) {
      best = t
      bestDist = dist
    }
  }
  return best
}

export function pickTarget<T extends JamTower, M extends JamMonster>(
  jam: JamState<T, M>,
  m: M,
  towers: readonly T[],
  level: number,
): T | null {
  const { type } = m
  if (level < JAM.level || !isJammer(type) || m.jamTried || jam.target || jam.jammed) return null
  const target = nearestTower(m, towers, JAM.reach[type], jam.last)
  if (!target) return null
  jam.target = target
  jam.source = m
  jam.warn = JAM.warn
  m.jamTried = true
  jam.tally[type].warnings++
  return target
}

/** Returns the tower at the moment the warning ends and the jam lands. */
export function tickJam<T extends JamTower, M extends JamMonster>(
  jam: JamState<T, M>,
  dt: number,
): T | null {
  if (jam.jammed) {
    jam.time -= dt
    if (jam.time <= 0) endJam(jam)
  }
  const target = jam.target
  if (!target) return null
  if (!target.alive || target.state !== 'active') {
    cancelWarning(jam)
    return null
  }
  jam.warn -= dt
  if (jam.warn > 0) return null
  jam.tally[jam.source!.type as Jammer].jams++
  cancelWarning(jam)
  jam.jammed = target
  jam.time = JAM.time
  jam.last = target
  return target
}

/** The monster died or left. */
export function monsterGone<T extends JamTower, M extends JamMonster>(
  jam: JamState<T, M>,
  m: M,
): void {
  if (m === jam.source) cancelWarning(jam)
}

/** The tower was sold. */
export function towerGone<T extends JamTower, M extends JamMonster>(
  jam: JamState<T, M>,
  tower: T,
): void {
  if (tower === jam.target) cancelWarning(jam)
  if (tower === jam.jammed) endJam(jam)
}
