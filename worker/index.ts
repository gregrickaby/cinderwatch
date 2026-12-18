export const BLOCKED = [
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

const ORIGINS = [
  'https://gregrickaby.github.io',
  'http://localhost:5173',
  'https://appassets.androidplatform.net',
  'cinderwatch://app',
]
const MAX_BODY = 200

export interface D1Statement {
  bind(...args: unknown[]): D1Statement
  run(): Promise<unknown>
  all(): Promise<{ results: Array<Record<string, unknown>> }>
}

export interface Env {
  DB: { prepare(sql: string): D1Statement }
  POST_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

function headers(request: Request, extra: Record<string, string> = {}) {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...extra,
  }
  const origin = request.headers.get('Origin')
  if (origin && ORIGINS.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin
    h['Vary'] = 'Origin'
  }
  return h
}

function json(request: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: headers(request) })
}

async function board(env: Env) {
  const { results } = await env.DB.prepare(
    'SELECT name, wave FROM scores ORDER BY wave DESC, id ASC LIMIT 10',
  ).all()
  return { scores: results.map((r) => ({ name: r.name, wave: r.wave })) }
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text()
  if (text.length > MAX_BODY || new TextEncoder().encode(text).length > MAX_BODY) return null
  try {
    const data = JSON.parse(text)
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null
  } catch {
    return null
  }
}

async function post(request: Request, env: Env) {
  const ip = request.headers.get('CF-Connecting-IP') ?? ''
  const { success } = await env.POST_LIMIT.limit({ key: ip })
  if (!success) return json(request, 429, { error: 'Too many tries. Wait a minute.' })

  const type = request.headers.get('Content-Type') ?? ''
  if (!type.toLowerCase().startsWith('application/json')) {
    return json(request, 415, { error: 'Send JSON.' })
  }

  const data = await readBody(request)
  if (!data) return json(request, 400, { error: 'Bad request.' })

  const name = typeof data.name === 'string' ? data.name.toUpperCase() : ''
  if (!/^[A-Z]{3}$/.test(name)) return json(request, 400, { error: 'Use 3 letters, A to Z.' })
  if (BLOCKED.includes(name)) return json(request, 400, { error: 'That name is not allowed.' })

  const wave = data.wave
  if (typeof wave !== 'number' || !Number.isInteger(wave) || wave < 1 || wave > 500) {
    return json(request, 400, { error: 'Wave must be 1 to 500.' })
  }

  await env.DB.prepare('INSERT INTO scores (name, wave, created_at) VALUES (?, ?, ?)')
    .bind(name, wave, Math.floor(Date.now() / 1000))
    .run()
  await env.DB.prepare(
    'DELETE FROM scores WHERE id NOT IN (SELECT id FROM scores ORDER BY wave DESC, id ASC LIMIT 10)',
  ).run()
  return json(request, 200, await board(env))
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (url.pathname !== '/scores') return json(request, 404, { error: 'Not found.' })
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: headers(request, {
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        }),
      })
    }
    if (request.method === 'GET') return json(request, 200, await board(env))
    if (request.method === 'POST') return post(request, env)
    return json(request, 405, { error: 'Method not allowed.' })
  },
}
