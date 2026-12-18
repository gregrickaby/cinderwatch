// Input check: mouse clicks on pads never land on the wrong target; touch taps still open the build menu.
// Usage: node tools/check-input.ts   (prints one line: ok, or what failed)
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
interface Pad {
  i: number
  x: number
  z: number
  sx: number
  sy: number
}
interface State {
  menu: number
  gold: number
  towers: number
}
interface HudButton {
  x: number
  y: number
}
interface Ptr {
  move: (x: number, y: number, buttons?: number) => Promise<CdpMessage>
  down: (x: number, y: number, b?: string) => Promise<CdpMessage>
  up: (x: number, y: number, b?: string) => Promise<CdpMessage>
}
interface Api {
  ev: (e: string) => Promise<unknown>
  send: (method: string, params?: Record<string, unknown>) => Promise<CdpMessage>
  ptr: Ptr
}
async function run(hash: string, touch: boolean, body: (api: Api) => Promise<void>) {
  const port = 9300 + Math.floor(Math.random() * 500),
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-input-'))
  const ch = spawn(
    CHROME,
    GL.concat([
      '--window-size=1440,900',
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
    ws!.addEventListener('message', (m: MessageEvent) => {
      const d: CdpMessage = JSON.parse(m.data)
      if (d.id && pend.has(d.id)) {
        pend.get(d.id)!(d)
        pend.delete(d.id)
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
    if (touch)
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await send('Page.navigate', { url: srv!.url + '#seed=1&manual=1&noscale=1&' + hash })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch {}
    }
    const mouse = (type: string, x: number, y: number, o: Record<string, unknown> = {}) =>
      send(
        'Input.dispatchMouseEvent',
        Object.assign({ type, x, y, button: 'none', buttons: 0, clickCount: 0 }, o),
      )
    const ptr = {
      move: (x: number, y: number, buttons = 0) =>
        mouse('mouseMoved', x, y, { buttons, button: buttons ? 'left' : 'none' }),
      down: (x: number, y: number, b = 'left') =>
        mouse('mousePressed', x, y, {
          button: b,
          buttons: b === 'left' ? 1 : b === 'right' ? 2 : 4,
          clickCount: 1,
        }),
      up: (x: number, y: number, b = 'left') =>
        mouse('mouseReleased', x, y, { button: b, buttons: 0, clickCount: 1 }),
    }
    return await body({ ev, send, ptr })
  } finally {
    ch.kill()
    await sleep(200)
    try {
      fs.rmSync(prof, { recursive: true, force: true })
    } catch {}
    untrack()
  }
}
const READY = `(() => { const c = __cw; c.UI.setManual(true); for (let i = 0; i < 600 && c.G.phase !== 'play'; i++) c.tick(1 / 30, false); c.tick(1 / 30, false); return c.G.phase; })()`
const TICK = `(__cw.tick(1 / 30, false), 1)`
const PADS = `(() => { const c = __cw, R = c.R, d = R.dpr || 1; return c.G.B.pads.map((p, i) => { const q = c.UI.proj(p.x, p.y, p.z); return { i, x: p.x, z: p.z, sx: q.x / d, sy: q.y / d }; }); })()`
const STATE = `(() => ({ menu: __cw.UI.menu ? __cw.G.B.pads.indexOf(__cw.UI.menu.pad) : -1, gold: __cw.G.gold, towers: __cw.G.B.pads.filter(p => p.tower).length }))()`
const HOVER = `(() => { __cw.tick(1 / 30, false); const U = __cw.UI; return U.hover ? __cw.G.B.pads.indexOf(U.hover.pad) : -1; })()`
;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = [],
    ck = (c: unknown, m: string) => {
      if (!c) fails.push(m)
    }
  await run('desk=1&cam=0,0,1', false, async ({ ev, ptr }) => {
    ck((await ev(READY)) === 'play', 'not in play phase')
    await ev(TICK)
    const pads = (await ev(PADS)) as Pad[]
    let best: { a: Pad; b: Pad; d: number } | null = null
    for (const a of pads)
      for (const b of pads)
        if (a.i < b.i) {
          const d = Math.hypot(a.x - b.x, a.z - b.z)
          if (!best || d < best.d) best = { a, b, d }
        }
    const { a, b } = best!,
      mx = (a.x + b.x) / 2,
      mz = (a.z + b.z) / 2
    await ev(`__cw.lock = [${mx}, ${mz}, 0.12]`)
    await ev(TICK)
    await ev(TICK)
    const P = (await ev(PADS)) as Pad[],
      A = P[a.i]!,
      B = P[b.i]!
    const at = (t: number): [number, number] => [A.sx + (B.sx - A.sx) * t, A.sy + (B.sy - A.sy) * t]
    let t0 = -1,
      t1 = -1
    for (let t = 0; t <= 1.001; t += 0.005) {
      const [x, y] = at(t)
      await ptr.move(x, y)
      const h = await ev(HOVER)
      if (h === a.i) t0 = t
      if (h === b.i && t1 < 0) t1 = t
    }
    const base = (await ev(STATE)) as State
    for (const btn of ['right', 'middle']) {
      const [x, y] = at(0)
      await ptr.move(x, y)
      await ptr.down(x, y, btn)
      await ptr.up(x, y, btn)
      await ev(TICK)
      const s = (await ev(STATE)) as State
      ck(
        s.menu === -1 && s.gold === base.gold && s.towers === base.towers,
        btn + ' click acted: ' + JSON.stringify(s),
      )
    }
    if (t0 < 0 || t1 < 0) fails.push('no pad-to-pad gap found (t0 ' + t0 + ' t1 ' + t1 + ')')
    else {
      const [x0, y0] = at(t0),
        [x1, y1] = at(t1),
        gap = Math.hypot(x1 - x0, y1 - y0)
      ck(gap < 6, 'gap ' + gap.toFixed(1) + ' px exceeds the click threshold')
      await ptr.move(x0, y0)
      await ptr.down(x0, y0)
      await ptr.move(x1, y1, 1)
      await ptr.up(x1, y1)
      await ev(TICK)
      ck(((await ev(STATE)) as State).menu === -1, 'press on A, release on B opened a menu')
    }
    {
      const [x, y] = at(0)
      await ptr.move(x, y)
      await ptr.down(x, y)
      await ptr.up(x, y)
      await ev(TICK)
      const s = (await ev(STATE)) as State
      ck(s.menu === a.i, 'left click did not open the menu (menu ' + s.menu + ')')
      await ev('__cw.UI.closeMenu()')
    }
    {
      const [x, y] = at(0)
      await ptr.move(x, y)
      await ptr.down(x, y)
      for (let k = 1; k <= 6; k++) await ptr.move(x + k * 8, y, 1)
      for (let k = 5; k >= 0; k--) await ptr.move(x + k * 8, y, 1)
      await ptr.up(x, y)
      await ptr.down(x, y)
      await ptr.up(x, y)
      await ev(TICK)
      ck(((await ev(STATE)) as State).menu === -1, 'tap right after a drag opened a menu')
      await sleep(200)
      await ptr.down(x, y)
      await ptr.up(x, y)
      await ev(TICK)
      ck(((await ev(STATE)) as State).menu === a.i, 'tap 200 ms after a drag did not open the menu')
      await ev('__cw.UI.closeMenu()')
    }
    {
      const [x, y] = at(0)
      await ptr.move(x, y)
      const ops: number[] = []
      for (let i = 0; i < 10; i++) {
        await ev('__cw.step(0.1)')
        await ev(TICK)
        ops.push(
          (await ev('__cw.UI.padMesh.visible ? __cw.UI.padMesh.material.opacity : -1')) as number,
        )
      }
      ck(
        ops.every((o) => o > 0 && Math.abs(o - ops[0]!) < 1e-6),
        'hover ring opacity varies: ' + ops.map((o) => o.toFixed(2)).join(','),
      )
      ck(Math.abs(ops[0]! - 0.75) < 0.01, 'hover ring opacity ' + ops[0])
    }
    const HUD = (id: string) =>
        ev(
          `(() => { const b = __cw.UI.hud.find(h => h.id === '${id}'); return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null; })()`,
        ),
      GS = `(() => ({ paused: __cw.G.paused, speed: __cw.G.speed }))()`
    await ev(TICK)
    const pb = (await HUD('pause')) as HudButton | null,
      sb = (await HUD('speed')) as HudButton | null,
      g0 = await ev(GS)
    if (!pb || !sb) fails.push('HUD buttons not found')
    else {
      await ptr.move(pb.x, pb.y)
      await ptr.down(pb.x, pb.y)
      await ptr.move(sb.x, sb.y, 1)
      await ptr.up(sb.x, sb.y)
      await ev(TICK)
      ck(
        JSON.stringify(await ev(GS)) === JSON.stringify(g0),
        'press on pause, release on speed fired a button',
      )
      const [ax, ay] = at(0)
      await ptr.move(pb.x, pb.y)
      await ptr.down(pb.x, pb.y)
      await ptr.move(ax, ay, 1)
      await ptr.up(ax, ay)
      await ev(TICK)
      const s2 = (await ev(STATE)) as State
      ck(
        s2.menu === -1 && JSON.stringify(await ev(GS)) === JSON.stringify(g0),
        'press on a HUD button, release on a pad acted: ' + JSON.stringify(s2),
      )
    }
    {
      const [x, y] = at(0)
      await ptr.move(x, y)
      await ptr.down(x, y)
      await ptr.move(x + 40, y, 1)
      await ev(TICK)
      const mid = (await ev('__cw.UI.gest && __cw.UI.gest.mode')) as string
      await ev(
        `window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true }))`,
      )
      ck(mid === 'pan', 'drag did not become a pan: ' + mid)
      ck(
        await ev('__cw.UI.gest === null && __cw.UI.ptrs.size === 0'),
        'pointercancel left the gesture set',
      )
      await sleep(200)
      await ev(TICK)
      const P2 = (await ev(PADS)) as Pad[],
        A2 = P2[a.i]!
      await ptr.move(A2.sx, A2.sy)
      await ptr.down(A2.sx, A2.sy)
      await ptr.up(A2.sx, A2.sy)
      await ev(TICK)
      ck(
        ((await ev(STATE)) as State).menu === a.i,
        'click after pointercancel did not open the menu',
      )
      await ev('__cw.UI.closeMenu()')
    }
  })
  await run('desk=0&cam=0,0,3', true, async ({ ev, send }) => {
    ck((await ev(READY)) === 'play', 'touch: not in play phase')
    await ev(TICK)
    const p = ((await ev(PADS)) as Pad[]).filter(
      (q) => q.sx > 100 && q.sx < 1340 && q.sy > 100 && q.sy < 800,
    )[0]
    if (!p) {
      fails.push('touch: no visible pad')
      return
    }
    await send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: p.sx, y: p.sy, id: 1 }],
    })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await ev(TICK)
    ck(((await ev(STATE)) as State).menu === p.i, 'touch tap did not open the menu')
  })
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
