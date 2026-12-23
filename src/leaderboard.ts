export const NAME_LENGTH = 3
export const WAVE_CAP = 500
export const BLOCKED: readonly string[] = [
  'ASS',
  'AZZ',
  'CNT',
  'COC',
  'COK',
  'CUM',
  'CUN',
  'DIC',
  'DIK',
  'DIX',
  'FAG',
  'FAP',
  'FCK',
  'FUC',
  'FUK',
  'FUQ',
  'HOE',
  'JAP',
  'JIZ',
  'KKK',
  'KMS',
  'KNT',
  'KOK',
  'KUM',
  'KYS',
  'NGR',
  'NIG',
  'SEX',
  'SHT',
  'TIT',
  'VAG',
  'WTF',
  'XXX',
]
export const TOP_N = 10
export const FETCH_TIMEOUT_MS = 3000
export const LEADERBOARD_URL = 'https://cinderwatch-scores.wiregrass-websites-llc.workers.dev'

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
  if (wave < 1) return false
  if (board.length < TOP_N) return true
  return wave > (board[TOP_N - 1] as Entry).wave
}

export function insertEntry(board: readonly Entry[], entry: Entry): Entry[] {
  return [...board, entry].sort((a, b) => b.wave - a.wave).slice(0, TOP_N)
}

export type PostResult = { ok: true; board: Entry[] } | { ok: false; reason: string }

export function parseScores(json: unknown): Entry[] | null {
  if (typeof json !== 'object' || json === null) return null
  const scores = (json as { scores?: unknown }).scores
  if (!Array.isArray(scores)) return null
  const entries: Entry[] = []
  for (const row of scores) {
    if (typeof row !== 'object' || row === null) continue
    const name = (row as { name?: unknown }).name
    const wave = (row as { wave?: unknown }).wave
    if (typeof name !== 'string') continue
    const checked = validateName(name)
    if (!checked.ok) continue
    if (!validWave(wave)) continue
    entries.push({ name: checked.name, wave })
    if (entries.length === TOP_N) break
  }
  return entries
}

export async function fetchBoard(
  fetchFn: typeof fetch = fetch,
  base: string = LEADERBOARD_URL,
): Promise<Entry[] | null> {
  if (!base) return null
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetchFn(`${base}/scores`, { signal: ac.signal })
    if (!res.ok) return null
    return parseScores(await res.json())
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function postScore(
  name: string,
  wave: number,
  fetchFn: typeof fetch = fetch,
  base: string = LEADERBOARD_URL,
): Promise<PostResult> {
  const checked = validateName(name)
  if (!checked.ok) return { ok: false, reason: checked.reason }
  if (!validWave(wave)) return { ok: false, reason: 'Wave must be 1 to 500.' }
  if (!base) return { ok: false, reason: 'The board is offline.' }
  try {
    const res = await fetchFn(`${base}/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: checked.name, wave }),
    })
    if (res.status === 429) {
      return { ok: false, reason: 'Too many tries. Wait a minute.' }
    }
    if (res.status !== 200) return { ok: false, reason: 'The board is offline.' }
    const board = parseScores(await res.json())
    if (!board) return { ok: false, reason: 'The board is offline.' }
    return { ok: true, board }
  } catch {
    return { ok: false, reason: 'The board is offline.' }
  }
}
