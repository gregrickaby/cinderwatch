// Cost check: upgrade and path costs scale with the battlefield (build cost does not), the menu shows the scaled price, and the sell refund counts what was paid.
// Usage: node tools/check-costs.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type CdpMessage, type CdpTarget } from './devtools.ts'
import { servePage, trackChrome, type Served } from './serve.ts'
let srv: Served | undefined
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const BODY = `(() => { const c = __cw, G = c.G, UI = c.UI, out = { level: G.level, phase: G.phase, kinds: {} };
  UI.setManual(true); const orig = c.PX.text, seen = []; c.PX.text = function (ctx, str) { seen.push(String(str)); return orig.apply(this, arguments); };
  const settle = () => { for (let k = 0; k < 90; k++) c.step(1 / 30); };
  const menuSeen = pad => { seen.length = 0; UI.menu = { pad, tower: pad.tower, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; c.tick(1 / 30, false); UI.menu = null; return seen.slice(); };
  for (const kind of c.TOWER_KINDS) {
    const pad = G.B.pads[0], r = { up: [], path: [], menu: [], refund: [] }; G.gold = 1e6;
    let t = c.buildTower(pad, kind, false); settle(); const build = c.TOWER[kind].cost[0]; r.build = build;
    for (let l = 0; l < 2; l++) { r.up.push([c.upgradeCost(t), c.TOWER[kind].cost[l + 1]]); r.menu.push(menuSeen(pad)); const g0 = G.gold; c.upgradeTower(t, false); r.paid = (r.paid || []).concat(g0 - G.gold); settle(); }
    r.menu.push(menuSeen(pad)); for (const pi of [0, 1]) r.path.push([c.upgradeCost(t, pi), c.TOWER_PATHS[kind][pi].cost]);
    const g1 = G.gold; c.upgradeTower(t, false, 1); r.paid.push(g1 - G.gold); settle(); r.spent = t.spent; r.upAfter = c.upgradeCost(t);
    const g2 = G.gold; c.sellTower(t); r.refund = G.gold - g2; out.kinds[kind] = r;
  }
  c.PX.text = orig; return out; })()`
interface Kind {
  up: [number, number][]
  path: [number, number][]
  menu: string[][]
  refund: number
  build: number
  paid: number[]
  spent: number
  upAfter: number
}
interface Out {
  level: number
  phase: string
  kinds: Record<string, Kind>
}
async function run(hash: string, size: string) {
  const port = 9300 + Math.floor(Math.random() * 500),
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-lvl-'))
  const ch = spawn(
    CHROME,
    GL.concat([
      '--window-size=' + size,
      '--force-device-scale-factor=1',
      '--remote-debugging-port=' + port,
      '--user-data-dir=' + prof,
      '--mute-audio',
      'about:blank',
    ]),
    { stdio: 'ignore' },
  )
  const untrack = trackChrome(ch, prof)
  try {
    let ws: WebSocket | null = null
    for (let i = 0; i < 80 && !ws; i++) {
      await sleep(150)
      try {
        const j: CdpTarget[] = await (await fetch('http://127.0.0.1:' + port + '/json')).json()
        const pg = j.find((t) => t.type === 'page')
        if (pg) ws = new WebSocket(pg.webSocketDebuggerUrl)
      } catch {}
    }
    if (!ws) throw new Error('could not start Chrome at ' + CHROME + ' (set CHROME)')
    await new Promise((r) => ws!.addEventListener('open', r))
    let id = 0
    const pend = new Map<number, (m: CdpMessage) => void>()
    ws!.addEventListener('message', (ev: MessageEvent) => {
      const m: CdpMessage = JSON.parse(ev.data)
      if (m.id && pend.has(m.id)) {
        pend.get(m.id)!(m)
        pend.delete(m.id)
      }
    })
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<CdpMessage>((r) => {
        const i = ++id
        pend.set(i, r)
        ws!.send(JSON.stringify({ id: i, method, params }))
      })
    const ev = async (e: string) => {
      const r = await send('Runtime.evaluate', {
        expression: e,
        returnByValue: true,
        awaitPromise: true,
      })
      if (r.result!.exceptionDetails)
        throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
      return r.result!.result.value
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.navigate', { url: srv!.url + '#seed=1&manual=1&noscale=1&' + hash })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch {}
    }
    const out = await ev(BODY)
    ws.close()
    return out
  } finally {
    ch.kill()
    await sleep(200)
    try {
      fs.rmSync(prof, { recursive: true, force: true })
    } catch {}
    untrack()
  }
}
;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = []
  for (const [level, mul] of [
    [0, 1],
    [6, 2.05],
    [10, 3.45],
  ] as const) {
    const r = (await run('desk=1&level=' + level, '1440,900')) as Out,
      tag = ' (L' + level + ')',
      f = (x: number) => (mul === 1 ? x : Math.round((x * Math.round(mul * 100)) / 500) * 5)
    if (r.phase !== 'play') {
      fails.push('phase was ' + r.phase + tag)
      continue
    }
    for (const kind in r.kinds) {
      const k = r.kinds[kind]!,
        tg = ' ' + kind + tag
      k.up.forEach(([got, base], i) => {
        if (got !== f(base))
          fails.push('upgrade ' + (i + 1) + ' cost ' + got + ' not ' + f(base) + tg)
        if (!k.menu[i]!.includes('Upgrade ' + f(base)))
          fails.push('menu lacks Upgrade ' + f(base) + tg)
        if (k.paid[i] !== f(base)) fails.push('paid ' + k.paid[i] + ' not ' + f(base) + tg)
      })
      k.path.forEach(([got, base], i) => {
        if (got !== f(base)) fails.push('path ' + i + ' cost ' + got + ' not ' + f(base) + tg)
        if (!k.menu[2]!.includes('' + f(base))) fails.push('path menu lacks ' + f(base) + tg)
      })
      if (k.paid[2] !== f(k.path[1]![1]))
        fails.push('path paid ' + k.paid[2] + ' not ' + f(k.path[1]![1]) + tg)
      if (k.upAfter !== 0) fails.push('maxed cost ' + k.upAfter + tg)
      const spent = k.build + k.up.reduce((a, [, b]) => a + f(b), 0) + f(k.path[1]![1])
      if (k.spent !== spent) fails.push('spent ' + k.spent + ' not ' + spent + tg)
      if (k.refund !== Math.round(0.6 * spent))
        fails.push('refund ' + k.refund + ' not ' + Math.round(0.6 * spent) + tg)
    }
  }
  console.log(
    fails.length
      ? 'FAIL ' +
          fails.slice(0, 6).join(' | ') +
          (fails.length > 6 ? ' | +' + (fails.length - 6) + ' more' : '')
      : 'ok',
  )
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
