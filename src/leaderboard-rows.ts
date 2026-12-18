import { TOP_N, type Entry } from './leaderboard'

export interface Row {
  rank: number
  name: string
  wave: number
}

export function rowsFor(entries: readonly Entry[]): Row[] {
  return entries.slice(0, TOP_N).map((e, i) => ({ rank: i + 1, name: e.name, wave: e.wave }))
}

export function statusFor(board: readonly Entry[] | null): 'offline' | 'empty' | 'ok' {
  if (!board) return 'offline'
  return board.length === 0 ? 'empty' : 'ok'
}

export function ordinal(n: number): string {
  const t = n % 100
  if (t >= 11 && t <= 13) return n + 'TH'
  return n + (n % 10 === 1 ? 'ST' : n % 10 === 2 ? 'ND' : n % 10 === 3 ? 'RD' : 'TH')
}
