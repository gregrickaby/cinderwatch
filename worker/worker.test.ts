import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import worker, { BLOCKED, type D1Statement, type Env } from './index.ts'

interface Row {
  id: number
  name: string
  wave: number
  created_at: number
}

function makeEnv(success = true): Env & { DB: { rows: Row[] } } {
  const rows: Row[] = []
  let nextId = 1
  const DB = {
    rows,
    prepare(sql: string): D1Statement {
      let args: unknown[] = []
      return {
        bind(...a: unknown[]) {
          args = a
          return this
        },
        async run() {
          if (/^\s*INSERT/i.test(sql)) {
            rows.push({
              id: nextId++,
              name: args[0] as string,
              wave: args[1] as number,
              created_at: args[2] as number,
            })
          }
          if (/^\s*DELETE/i.test(sql)) {
            const keep = new Set(
              [...rows]
                .sort((a, b) => b.wave - a.wave || a.id - b.id)
                .slice(0, 10)
                .map((r) => r.id),
            )
            for (let i = rows.length - 1; i >= 0; i--) {
              if (!keep.has(rows[i]!.id)) rows.splice(i, 1)
            }
          }
          return { success: true }
        },
        async all() {
          const results = [...rows]
            .sort((a, b) => b.wave - a.wave || a.id - b.id)
            .slice(0, 10)
            .map((r) => ({ name: r.name, wave: r.wave }))
          return { results }
        },
      }
    },
  }
  const POST_LIMIT = { limit: async () => ({ success }) }
  return { DB, POST_LIMIT }
}

const URL_ = 'https://api.example.com/scores'

function post(env: Env, body: unknown, raw = false) {
  return worker.fetch(
    new Request(URL_, {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '203.0.113.9', 'Content-Type': 'application/json' },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
    env,
  )
}

test('GET on empty table', async () => {
  const res = await worker.fetch(new Request(URL_), makeEnv())
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { scores: [] })
  assert.equal(res.headers.get('Content-Type'), 'application/json')
  assert.equal(res.headers.get('Cache-Control'), 'no-store')
})

test('POST uppercases and stores', async () => {
  const env = makeEnv()
  const res = await post(env, { name: 'abc', wave: 5 })
  assert.equal(res.status, 200)
  const body = await res.json()
  assert.deepEqual(body.scores, [{ name: 'ABC', wave: 5 }])
  assert.deepEqual(Object.keys(env.DB.rows[0]!).sort(), ['created_at', 'id', 'name', 'wave'])
})

test('POST without a JSON content type returns 415 and stores nothing', async () => {
  for (const type of [null, 'text/plain']) {
    const env = makeEnv()
    const headers: Record<string, string> = { 'CF-Connecting-IP': '203.0.113.9' }
    if (type) headers['Content-Type'] = type
    const res = await worker.fetch(
      new Request(URL_, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'ABC', wave: 5 }),
      }),
      env,
    )
    assert.equal(res.status, 415)
    assert.equal(env.DB.rows.length, 0)
  }
})

test('bad names return 400', async () => {
  for (const name of ['<b>', 'ABCD', 'AB', 'A1C', 5, null]) {
    const env = makeEnv()
    const res = await post(env, { name, wave: 5 })
    assert.equal(res.status, 400, String(name))
    assert.deepEqual(await res.json(), { error: 'Use 3 letters, A to Z.' })
    assert.equal(env.DB.rows.length, 0)
  }
})

test('blocked names return 400', async () => {
  for (const name of BLOCKED) {
    const res = await post(makeEnv(), { name: name.toLowerCase(), wave: 5 })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { error: 'That name is not allowed.' })
  }
})

test('POST prunes the table to the top 10', async () => {
  const env = makeEnv()
  for (let i = 0; i < 12; i++) {
    await post(env, { name: 'ABC', wave: i < 2 ? 1 : 10 + i })
  }
  assert.equal(env.DB.rows.length, 10)
  assert.ok(env.DB.rows.every((r) => r.wave >= 12))
})

test('prune keeps the earlier id on a tie at 10th', async () => {
  const env = makeEnv()
  for (let i = 0; i < 9; i++) await post(env, { name: 'ABC', wave: 50 })
  await post(env, { name: 'AAA', wave: 5 })
  await post(env, { name: 'BBB', wave: 5 })
  assert.equal(env.DB.rows.length, 10)
  assert.ok(env.DB.rows.some((r) => r.name === 'AAA'))
  assert.ok(!env.DB.rows.some((r) => r.name === 'BBB'))
})

test('bad waves return 400', async () => {
  for (const wave of [0, 501, 2.5, '5', null]) {
    const res = await post(makeEnv(), { name: 'ABC', wave })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { error: 'Wave must be 1 to 500.' })
  }
})

test('oversized and malformed bodies return 400', async () => {
  const big = await post(
    makeEnv(),
    JSON.stringify({ name: 'ABC', wave: 5, pad: 'x'.repeat(300) }),
    true,
  )
  assert.equal(big.status, 400)
  const bad = await post(makeEnv(), '{nope', true)
  assert.equal(bad.status, 400)
  const arr = await post(makeEnv(), '[]', true)
  assert.equal(arr.status, 400)
})

test('rate limited returns 429 and writes nothing', async () => {
  const env = makeEnv(false)
  const res = await post(env, { name: 'ABC', wave: 5 })
  assert.equal(res.status, 429)
  assert.deepEqual(await res.json(), { error: 'Too many tries. Wait a minute.' })
  assert.equal(env.DB.rows.length, 0)
})

test('board is capped, ordered, ties keep insert order', async () => {
  const env = makeEnv()
  const names = 'AAA BBB CCC DDD EEE FFF GGG HHH III JJJ KKK LLL'.split(' ')
  for (const [i, name] of names.entries()) {
    await post(env, { name, wave: i === 11 ? 50 : 10 })
  }
  const res = await worker.fetch(new Request(URL_), env)
  const { scores } = await res.json()
  assert.equal(scores.length, 10)
  assert.deepEqual(scores[0], { name: 'LLL', wave: 50 })
  assert.deepEqual(
    scores.slice(1).map((s: { name: string }) => s.name),
    names.slice(0, 9),
  )
})

test('routing and CORS', async () => {
  const env = makeEnv()
  assert.equal((await worker.fetch(new Request('https://x.test/other'), env)).status, 404)
  assert.equal((await worker.fetch(new Request(URL_, { method: 'PUT' }), env)).status, 405)
  const pre = await worker.fetch(
    new Request(URL_, { method: 'OPTIONS', headers: { Origin: 'https://gregrickaby.github.io' } }),
    env,
  )
  assert.equal(pre.status, 204)
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://gregrickaby.github.io')
  assert.equal(pre.headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS')
  assert.equal(pre.headers.get('Access-Control-Allow-Headers'), 'Content-Type')
  const local = await worker.fetch(
    new Request(URL_, { headers: { Origin: 'http://localhost:5173' } }),
    env,
  )
  assert.equal(local.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5173')
  for (const app of ['https://appassets.androidplatform.net', 'cinderwatch://app']) {
    const res = await worker.fetch(new Request(URL_, { headers: { Origin: app } }), env)
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), app)
  }
  const other = await worker.fetch(
    new Request(URL_, { headers: { Origin: 'https://evil.test' } }),
    env,
  )
  assert.equal(other.headers.get('Access-Control-Allow-Origin'), null)
})

test('blocklist matches src/leaderboard.ts', () => {
  const src = fs.readFileSync(new URL('../src/leaderboard.ts', import.meta.url), 'utf8')
  const match = src.match(/BLOCKED[^=]*=\s*\[([^\]]*)\]/)
  assert.ok(match)
  const list = [...match[1]!.matchAll(/'([A-Z]+)'/g)].map((m) => m[1])
  assert.deepEqual(list, [...BLOCKED])
})
