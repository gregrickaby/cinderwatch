import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BLOCKED,
  FETCH_TIMEOUT_MS,
  LEADERBOARD_URL,
  TOP_N,
  WAVE_CAP,
  fetchBoard,
  insertEntry,
  makesTopTen,
  parseScores,
  postScore,
  validWave,
  validateName,
  type Entry,
} from './leaderboard'

const nameError = 'Use 3 letters, A to Z.'
const offline = 'The board is offline.'
const base = 'https://board.test'

describe('validateName', () => {
  it('rejects angle brackets', () => {
    expect(validateName('<b>')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects names shorter than 3 letters', () => {
    expect(validateName('ab')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects names longer than 3 letters', () => {
    expect(validateName('abcd')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects digits', () => {
    expect(validateName('a1c')).toEqual({ ok: false, reason: nameError })
  })

  it('rejects spaces', () => {
    expect(validateName('a c')).toEqual({ ok: false, reason: nameError })
  })

  it('does not trim spaces', () => {
    expect(validateName(' abc')).toEqual({ ok: false, reason: nameError })
  })

  it('accepts abc and uppercases it', () => {
    expect(validateName('abc')).toEqual({ ok: true, name: 'ABC' })
  })

  it('lists 33 blocked names', () => {
    expect(BLOCKED).toHaveLength(33)
  })

  it('rejects kkk in lowercase', () => {
    expect(validateName('kkk')).toEqual({
      ok: false,
      reason: 'That name is not allowed.',
    })
  })

  for (const word of BLOCKED) {
    it(`rejects blocked name ${word.toLowerCase()}`, () => {
      expect(validateName(word.toLowerCase())).toEqual({
        ok: false,
        reason: 'That name is not allowed.',
      })
    })
  }
})

describe('validWave', () => {
  it('rejects 0', () => {
    expect(validWave(0)).toBe(false)
  })

  it('accepts 1', () => {
    expect(validWave(1)).toBe(true)
  })

  it('accepts WAVE_CAP', () => {
    expect(validWave(WAVE_CAP)).toBe(true)
  })

  it('rejects WAVE_CAP + 1', () => {
    expect(validWave(WAVE_CAP + 1)).toBe(false)
  })

  it('rejects 2.5', () => {
    expect(validWave(2.5)).toBe(false)
  })

  it('rejects NaN', () => {
    expect(validWave(NaN)).toBe(false)
  })

  it('rejects the string 5', () => {
    expect(validWave('5')).toBe(false)
  })
})

describe('makesTopTen', () => {
  it('is false for a count of 0', () => {
    expect(makesTopTen([], 0)).toBe(false)
  })

  it('is true on an empty board', () => {
    expect(makesTopTen([], 1)).toBe(true)
  })

  it('is true with fewer than 10 entries', () => {
    const board: Entry[] = Array.from({ length: TOP_N - 1 }, (_, i) => ({
      name: 'AAA',
      wave: 50 - i,
    }))
    expect(makesTopTen(board, 1)).toBe(true)
  })

  it('is false when tied with the 10th entry', () => {
    const board: Entry[] = Array.from({ length: TOP_N }, (_, i) => ({
      name: 'AAA',
      wave: 100 - i,
    }))
    expect(makesTopTen(board, board[TOP_N - 1]?.wave ?? 0)).toBe(false)
  })

  it('is true when above the 10th entry', () => {
    const board: Entry[] = Array.from({ length: TOP_N }, (_, i) => ({
      name: 'AAA',
      wave: 100 - i,
    }))
    expect(makesTopTen(board, (board[TOP_N - 1]?.wave ?? 0) + 1)).toBe(true)
  })
})

describe('insertEntry', () => {
  it('sorts by wave, highest first', () => {
    const board: Entry[] = [
      { name: 'AAA', wave: 30 },
      { name: 'BBB', wave: 10 },
    ]
    const next = insertEntry(board, { name: 'CCC', wave: 20 })
    expect(next.map((e) => e.name)).toEqual(['AAA', 'CCC', 'BBB'])
  })

  it('keeps existing entries ahead of a new entry on a tie', () => {
    const board: Entry[] = [
      { name: 'OLD', wave: 20 },
      { name: 'TIE', wave: 15 },
      { name: 'LOW', wave: 10 },
    ]
    const next = insertEntry(board, { name: 'NEW', wave: 15 })
    expect(next.map((e) => e.name)).toEqual(['OLD', 'TIE', 'NEW', 'LOW'])
  })

  it('caps the result at 10 entries from an 11-entry input', () => {
    const board: Entry[] = Array.from({ length: TOP_N + 1 }, (_, i) => ({
      name: `N${i}`,
      wave: 20 - i,
    }))
    const next = insertEntry(board, { name: 'NEW', wave: 1 })
    expect(next).toHaveLength(TOP_N)
    expect(next.map((e) => e.wave)).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11])
  })

  it('does not mutate its input array', () => {
    const board: Entry[] = [
      { name: 'AAA', wave: 10 },
      { name: 'BBB', wave: 30 },
    ]
    const snapshot = board.map((e) => ({ ...e }))
    const next = insertEntry(board, { name: 'CCC', wave: 20 })
    expect(board).toEqual(snapshot)
    expect(next).not.toBe(board)
  })
})

describe('parseScores', () => {
  it('returns null for null, an object without scores, and non-array scores', () => {
    expect(parseScores(null)).toBeNull()
    expect(parseScores({})).toBeNull()
    expect(parseScores({ scores: 'x' })).toBeNull()
  })

  it('drops bad rows and keeps a lowercase name as uppercase', () => {
    const parsed = parseScores({
      scores: [{ name: '<b>', wave: 5 }, { name: 'BBB', wave: 0 }, null, { name: 'abc', wave: 3 }],
    })
    expect(parsed).toEqual([{ name: 'ABC', wave: 3 }])
  })

  it('keeps at most 10 entries in order', () => {
    const scores = Array.from({ length: 12 }, (_, i) => ({
      name: 'AAA',
      wave: 12 - i,
    }))
    const parsed = parseScores({ scores })
    expect(parsed).toHaveLength(TOP_N)
    expect(parsed?.map((e) => e.wave)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3])
  })
})

describe('fetchBoard', () => {
  it('returns null without fetch when the base is empty', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    expect(await fetchBoard(fetchFn, '')).toBeNull()
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('points at the deployed leaderboard worker', () => {
    expect(LEADERBOARD_URL).toBe('https://cinderwatch-scores.wiregrass-websites-llc.workers.dev')
  })

  it('returns the parsed board on 200', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(
      new Response(JSON.stringify({ scores: [{ name: 'abc', wave: 3 }] }), {
        status: 200,
      }),
    )
    expect(await fetchBoard(fetchFn, base)).toEqual([{ name: 'ABC', wave: 3 }])
    expect(fetchFn).toHaveBeenCalledWith(`${base}/scores`, {
      signal: expect.any(AbortSignal),
    })
  })

  it('returns null on a 500', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(new Response('{"error":"x"}', { status: 500 }))
    expect(await fetchBoard(fetchFn, base)).toBeNull()
  })

  it('returns null when fetch rejects', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockRejectedValue(new Error('offline'))
    expect(await fetchBoard(fetchFn, base)).toBeNull()
  })

  it('returns null on bad json', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(new Response('not json', { status: 200 }))
    expect(await fetchBoard(fetchFn, base)).toBeNull()
  })
  describe('without AbortSignal.timeout', () => {
    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    it('still returns the board on 200', async () => {
      vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
        throw new TypeError('missing')
      })
      const fetchFn = vi.fn<typeof fetch>()
      fetchFn.mockResolvedValue(
        new Response(JSON.stringify({ scores: [{ name: 'abc', wave: 3 }] }), { status: 200 }),
      )
      expect(await fetchBoard(fetchFn, base)).toEqual([{ name: 'ABC', wave: 3 }])
    })

    it('aborts and returns null after the timeout', async () => {
      vi.useFakeTimers()
      const fetchFn = vi.fn<typeof fetch>(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
          }),
      )
      const result = fetchBoard(fetchFn, base)
      await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS)
      expect(await result).toBeNull()
    })
  })
})

describe('postScore', () => {
  it('rejects a bad name with the name reason and no fetch', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    expect(await postScore('<b>', 5, fetchFn, base)).toEqual({
      ok: false,
      reason: nameError,
    })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('rejects wave 0 with no fetch', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    expect(await postScore('ABC', 0, fetchFn, base)).toMatchObject({ ok: false })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('returns offline without fetch when the base is empty', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    expect(await postScore('ABC', 5, fetchFn, '')).toEqual({
      ok: false,
      reason: offline,
    })
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('sends an uppercase POST body and returns the board', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(
      new Response(JSON.stringify({ scores: [{ name: 'ABC', wave: 5 }] }), {
        status: 200,
      }),
    )
    expect(await postScore('abc', 5, fetchFn, base)).toEqual({
      ok: true,
      board: [{ name: 'ABC', wave: 5 }],
    })
    expect(fetchFn).toHaveBeenCalledWith(`${base}/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":"ABC","wave":5}',
    })
  })

  it('returns the rate limit reason on 429', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(new Response('{"error":"slow"}', { status: 429 }))
    expect(await postScore('ABC', 5, fetchFn, base)).toEqual({
      ok: false,
      reason: 'Too many tries. Wait a minute.',
    })
  })

  it('returns offline on a 500', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(new Response('{"error":"x"}', { status: 500 }))
    expect(await postScore('ABC', 5, fetchFn, base)).toEqual({
      ok: false,
      reason: offline,
    })
  })

  it('returns offline when fetch rejects', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockRejectedValue(new Error('offline'))
    expect(await postScore('ABC', 5, fetchFn, base)).toEqual({
      ok: false,
      reason: offline,
    })
  })

  it('returns offline on a 200 with a bad board', async () => {
    const fetchFn = vi.fn<typeof fetch>()
    fetchFn.mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }))
    expect(await postScore('ABC', 5, fetchFn, base)).toEqual({
      ok: false,
      reason: offline,
    })
  })
})
