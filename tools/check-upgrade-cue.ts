// Upgrade cue check: an affordable, non-maxed tower shows a chevron cue; it hides when unaffordable, while its menu is open and after it closes, until the tower levels up; maxed towers show none.
// Usage: node tools/check-upgrade-cue.ts   (prints one line: ok, or what failed)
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
const BODY = `(() => { const c = __cw, G = c.G, UI = c.UI, out = { phase: null, steps: {} };
  UI.setManual(true); G.B.pads.forEach(p => { if (p.tower) p.tower.sell(); }); G.towers.length = 0; c.build(0, 'archer', 0); c.tick(1 / 30, false); out.phase = G.phase;
  const t = G.B.pads[0].tower, has = () => (c.tick(1 / 30, false), (UI.cues || []).some(q => q.idx === t.idx));
  G.gold = 99999; out.steps.afford = has();
  G.gold = 0; out.steps.broke = has();
  G.gold = 99999; has(); UI.menu = { pad: t.pad, tower: t, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; out.steps.open = has();
  UI.menu = null; out.steps.closed = has();
  c.build(1, 'archer', 0); const u = G.B.pads[1].tower, hasU = () => (c.tick(1 / 30, false), (UI.cues || []).some(q => q.idx === u.idx)); G.gold = 0; hasU(); UI.menu = { pad: u.pad, tower: u, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; hasU(); UI.menu = null; hasU(); G.gold = 99999; out.steps.brokeThenAfford = hasU();
  G.gold += 99999; c.upgradeTower(t, false); for (let k = 0; k < 90; k++) c.step(1 / 30); G.gold = 99999; out.steps.lvl1 = has() ; out.lvl = t.lvl;
  UI.menu = { pad: t.pad, tower: t, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; has(); c.upgradeTower(t, false); for (let k = 0; k < 90; k++) c.tick(1 / 30, false); UI.menu = null; G.gold = 99999; out.steps.boughtInMenu = has(); out.lvlB = t.lvl;
  G.gold += 99999; c.upgradeTower(t, false); for (let k = 0; k < 90; k++) c.step(1 / 30); G.gold += 99999; c.upgradeTower(t, false, 0); for (let k = 0; k < 90; k++) c.step(1 / 30); G.gold = 99999; out.steps.max = has(); out.maxLvl = t.lvl;
  return out; })()`
interface Steps {
  [key: string]: boolean
  afford: boolean
  broke: boolean
  open: boolean
  closed: boolean
  brokeThenAfford: boolean
  lvl1: boolean
  boughtInMenu: boolean
  max: boolean
}
interface Out {
  phase: string
  steps: Steps
  lvl: number
  lvlB: number
  maxLvl: number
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
    const st = r.steps,
      want: Steps = {
        afford: true,
        broke: false,
        open: false,
        closed: false,
        brokeThenAfford: true,
        lvl1: true,
        boughtInMenu: true,
        max: false,
      }
    for (const k in want)
      if (st[k] !== want[k]) fails.push(k + ': cue ' + st[k] + ', want ' + want[k] + tag)
    if (r.maxLvl !== 3) fails.push('tower lvl ' + r.maxLvl + ', want 3' + tag)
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
