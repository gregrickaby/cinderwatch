// Level label check: the tower menu draws "Lv N/4" with no star icons, and no N/4 label is drawn over towers when no menu is open.
// Usage: node tools/check-level-label.ts   (prints one line: ok, or what failed)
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
const BODY = `(() => { const c = __cw, G = c.G, UI = c.UI, out = { phase: null, world: [], menu: {}, w: UI.ctx.canvas.width, h: UI.ctx.canvas.height };
  UI.setManual(true); G.B.pads.forEach(p => { if (p.tower) p.tower.sell(); }); G.towers.length = 0; c.build(0, 'archer', 2); c.build(1, 'archer', 0); c.tick(1 / 30, false); out.phase = G.phase;
  const orig = c.PX.text, oicon = c.PX.icon, seen = [], pos = {}; c.PX.text = function (ctx, str, x) { seen.push(String(str)); return orig.apply(this, arguments); };
  c.PX.icon = function (ctx, name, x) { if (/^star/.test(name) && pos.star0 === undefined) pos.star0 = x; return oicon.apply(this, arguments); };
  UI.menu = null; seen.length = 0; c.tick(1 / 30, false); out.world = seen.filter(x => x.endsWith('/4'));
  for (const [name, i] of [['lvl3', 0], ['lvl1', 1]]) { seen.length = 0; delete pos.star0; const pad = G.B.pads[i]; UI.menu = { pad, tower: pad.tower, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; c.tick(1 / 30, false); out.menu[name] = seen.slice(); out.menu[name + 'Stars'] = pos.star0 !== undefined; }
  UI.menu = null; c.PX.text = orig; c.PX.icon = oicon; return out; })()`
interface Menu {
  lvl3: string[]
  lvl1: string[]
  lvl3Stars: boolean
  lvl1Stars: boolean
  [key: string]: string[] | boolean
}
interface Out {
  phase: string
  world: string[]
  menu: Menu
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
  for (const [hash, size] of [
    ['desk=1&k=6', '1440,900'],
    ['desk=0&k=6', '390,844'],
  ] as [string, string][]) {
    const r = (await run(hash, size)) as Out,
      tag = ' (' + hash + ')'
    if (r.phase !== 'play') {
      fails.push('phase was ' + r.phase + tag)
      continue
    }
    if (r.world.length)
      fails.push('N/4 drawn over towers with no menu open: ' + r.world.join(',') + tag)
    if (!r.menu.lvl3.includes('Lv 3/4')) fails.push('path menu lacks "Lv 3/4"' + tag)
    if (!r.menu.lvl1.includes('Lv 1/4')) fails.push('upgrade menu lacks "Lv 1/4"' + tag)
    for (const m of ['lvl3', 'lvl1']) {
      if (r.menu[m + 'Stars']) fails.push(m + ' menu still draws stars' + tag)
    }
  }
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
