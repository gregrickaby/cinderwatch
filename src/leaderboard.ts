export const NAME_LENGTH = 3
export const WAVE_CAP = 500
export const BLOCKED: readonly string[] = ['ASS', 'CUM', 'FAG', 'SEX', 'TIT']
export const TOP_N = 10

export interface Entry {
  name: string
  wave: number
}
export type NameResult = { ok: true; name: string } | { ok: false; reason: string }

export function validateName(input: string): NameResult {
  const name = input.toUpperCase()
  if (name.length !== NAME_LENGTH || !/^[A-Z]{3}$/.test(name)) {
    return { ok: false, reason: 'Use 3 letters, A to Z.' }
  }
  if (BLOCKED.includes(name)) {
    return { ok: false, reason: 'That name is not allowed.' }
  }
  return { ok: true, name }
}

export function validWave(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= WAVE_CAP
}

export function makesTopTen(board: readonly Entry[], wave: number): boolean {
  if (board.length < TOP_N) return true
  return wave > (board[TOP_N - 1] as Entry).wave
}

export function insertEntry(board: readonly Entry[], entry: Entry): Entry[] {
  return [...board, entry].sort((a, b) => b.wave - a.wave).slice(0, TOP_N)
}
