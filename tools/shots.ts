// Screenshots for the README: battle, the four lands, the game over screen and the leaderboard, written to media/.
// The leaderboard fetch is stubbed in the page with made-up scores, so nothing reaches the live API. Input is real pointer and key events.
// Usage: node tools/shots.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. URL=<address> uses a page that is already served.
// Needs Chrome (set CHROME) and ImageMagick's magick (set MAGICK) to join and encode the images.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type CdpMessage, type CdpRemoteObject, type CdpTarget } from './devtools.ts'
import { servePage, trackChrome, type Served } from './serve.ts'
let srv: Served | undefined
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const MAGICK = process.env.MAGICK || 'magick'
const MEDIA = path.join(path.dirname(import.meta.dirname), 'media')
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
interface Rect {
  id: string
  x: number
  y: number
  w: number
  h: number
}
interface LbState {
  mode: string
  blink?: boolean
  shareButtons: boolean
  rows: unknown[] | null
}
type Remote = CdpRemoteObject & { objectId?: string }
interface Api {
  ev: (e: string) => Promise<unknown>
  call: (fn: string, ...args: unknown[]) => Promise<unknown>
  tick: (n: number, dt?: number) => Promise<unknown>
  state: () => Promise<LbState>
  fight: (min: number, maxSteps?: number) => Promise<[string, number, number, number, number]>
  key: (key: string) => Promise<void>
  click: (rid: string) => Promise<void>
  shot: (file: string) => Promise<void>
}
const QUALITY = process.env.QUALITY || '88'
const STUB = `(() => {
  const real = window.fetch.bind(window)
  const names = ['MAR', 'JOY', 'TEO', 'LIV', 'NAX', 'DEV', 'IRA', 'OLE', 'PIA', 'ZED']
  const waves = [45, 38, 33, 29, 24, 21, 17, 14, 11, 8]
  const board = names.map((name, i) => ({ name, wave: waves[i] }))
  window.fetch = async (u, o) => {
    if (!String(u).endsWith('/scores')) return real(u, o)
    if (o && o.method === 'POST')
      return new Response(JSON.stringify({ scores: [...board, JSON.parse(o.body)].sort((a, b) => b.wave - a.wave).slice(0, 10) }), { status: 200 })
    return new Response(JSON.stringify({ scores: board }), { status: 200 })
  }
})()`
const KEYS: Record<string, number> = { ArrowUp: 38, ArrowRight: 39, Enter: 13 }
const W = 1920,
  H = 1080

async function page(hash: string, w: number, h: number, body: (api: Api) => Promise<string[]>) {
  const port = 9300 + Math.floor(Math.random() * 500),
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-shots-'))
  const ch = spawn(
    CHROME,
    GL.concat([
      '--window-size=' + w + ',' + h,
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
    const errs: string[] = []
    const pend = new Map<number, (m: CdpMessage) => void>()
    ws!.addEventListener('message', (ev: MessageEvent) => {
      const m: CdpMessage = JSON.parse(ev.data)
      if (m.id && pend.has(m.id)) {
        pend.get(m.id)!(m)
        pend.delete(m.id)
      } else if (m.method === 'Runtime.exceptionThrown')
        errs.push(
          m.params!.exceptionDetails!.exception?.description || m.params!.exceptionDetails!.text,
        )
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
    const call = async (fn: string, ...args: unknown[]) => {
      const win = (await send('Runtime.evaluate', { expression: 'window' })).result!
        .result as Remote
      const r = await send('Runtime.callFunctionOn', {
        objectId: win.objectId,
        functionDeclaration: fn,
        arguments: args.map((value) => ({ value })),
        returnByValue: true,
        awaitPromise: true,
      })
      if (r.result!.exceptionDetails)
        throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
      return r.result!.result.value
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB })
    await send('Page.navigate', { url: srv!.url + '#manual=1&noscale=1&desk=1&' + hash })
    for (let i = 0; i < 120; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch {}
    }
    const api: Api = {
      ev,
      call,
      tick: (n: number, dt = 1 / 30) =>
        call(
          'function (n, dt) { for (let i = 0; i < n; i++) __cw.tick(dt, false); __cw.tick(0.0001, true) }',
          n,
          dt,
        ),
      state: () => ev('__cw.UI.lbState()') as Promise<LbState>,
      // play on until enough monsters are on the road, so the picture has a fight in it
      fight: (min: number, maxSteps = 6000) =>
        call(
          `function (min, maxSteps) {
          const G = __cw.G
          for (let i = 0; i < maxSteps && !(G.phase === 'play' && G.mons.length >= min); i++) __cw.tick(1 / 30, false)
          __cw.tick(0.0001, true)
          return [G.phase, G.mons.length, G.towers ? G.towers.length : -1, G.level, G.k]
        }`,
          min,
          maxSteps,
        ) as Promise<[string, number, number, number, number]>,
      key: async (key: string) => {
        for (const type of ['rawKeyDown', 'keyUp'])
          await send('Input.dispatchKeyEvent', {
            type,
            key,
            code: key,
            windowsVirtualKeyCode: KEYS[key],
          })
        await sleep(30)
        await api.tick(1)
      },
      click: async (rid: string) => {
        const hud = (await ev(
          '__cw.UI.hud.map((r) => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h }))',
        )) as Rect[]
        const r = hud.find((q) => q.id === rid)
        if (!r) throw new Error('no HUD rect ' + rid)
        const x = Math.round(r.x + r.w / 2),
          y = Math.round(r.y + r.h / 2)
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
        for (const type of ['mousePressed', 'mouseReleased'])
          await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
        await sleep(300)
        await api.tick(1)
      },
      // draw once more, then wait for the blinking cursor to be lit before the capture
      shot: async (file: string) => {
        await api.tick(1)
        for (let i = 0; i < 20 && !(await api.state()).blink; i++) await sleep(50)
        await api.tick(1)
        const r = await send('Page.captureScreenshot', { format: 'png' })
        fs.writeFileSync(file, Buffer.from(r.result!.data, 'base64'))
      },
    }
    await sleep(1500)
    const out = await body(api)
    ws.close()
    return out.concat(errs.map((e) => 'page error: ' + String(e).slice(0, 200)))
  } finally {
    ch.kill()
    await sleep(200)
    try {
      fs.rmSync(prof, { recursive: true, force: true })
    } catch {}
    untrack()
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-shots-out-'))
const jpg = (inputs: string[], out: string, extra: string[] = []) => {
  const args =
    inputs.length === 1
      ? [inputs[0]!]
      : [
          '(',
          inputs[0]!,
          inputs[1]!,
          '+append',
          ')',
          '(',
          inputs[2]!,
          inputs[3]!,
          '+append',
          ')',
          '-append',
        ]
  execFileSync(MAGICK, args.concat(extra, ['-quality', QUALITY, '-sampling-factor', '4:2:0', out]))
}

async function battle(name: string, hash: string, w: number, h: number, min: number) {
  const file = path.join(tmp, name + '.png')
  const f = await page(hash, w, h, async (a) => {
    const s = await a.fight(min)
    if (s[0] !== 'play' || s[1] < min) return ['no fight for ' + name + ' ' + JSON.stringify(s)]
    // drop the first-sighting tips, let banners fade and keep the fight going
    await a.call(
      `function (min) {
      __cw.UI.tips.length = 0
      __cw.UI.tip = null
      for (let i = 0; i < 900 && (__cw.UI.msg || __cw.G.mons.length < min); i++) {
        __cw.UI.tips.length = 0
        __cw.UI.tip = null
        __cw.tick(1 / 30, false)
      }
      __cw.tick(0.0001, true)
    }`,
      min,
    )
    await a.shot(file)
    return []
  })
  return { file, f }
}

async function gameOver(file: string) {
  return page('seed=3&biome=ember&level=3&k=6&ff=75', W, H, async (a) => {
    const s0 = await a.fight(5)
    if (s0[0] !== 'play') return ['game over scene is not in play ' + JSON.stringify(s0)]
    await a.ev('(() => { __cw.UI.setManual(true); __cw.G.lives = 0; __cw.tick(1 / 30, false) })()')
    await a.tick(100)
    let s = await a.state()
    if (s.mode !== 'entry') return ['expected the initials step, got ' + s.mode]
    // J, O, Y
    for (const [i, c] of ['J', 'O', 'Y'].entries()) {
      for (let k = 0; k < c.charCodeAt(0) - 65; k++) await a.key('ArrowUp')
      if (i < 2) await a.key('ArrowRight')
    }
    await a.click('lb-save')
    await sleep(300)
    await a.tick(60)
    s = await a.state()
    if (s.mode !== 'board' || !s.shareButtons) return ['no share buttons, mode ' + s.mode]
    const wave = (await a.ev('__cw.G.level * __cw.WPL + Math.max(1, __cw.G.k)')) as number
    if (wave < 8 || wave > 45) return ['wave ' + wave + ' is not believable']
    await a.shot(file)
    return []
  })
}

async function leaderboard(file: string) {
  return page('seed=3&biome=frost&level=1&k=3&ff=60', W, H, async (a) => {
    await sleep(1000)
    // the HUD button shows only in the first seconds of a run, so go back to them
    await a.ev('__cw.UI.titleT = 1')
    await a.tick(1)
    await a.click('lb')
    await a.ev('__cw.UI.titleT = 99')
    await sleep(500)
    await a.tick(30)
    const s = await a.state()
    if (!s.rows || s.rows.length !== 10) return ['leaderboard rows: ' + JSON.stringify(s.rows)]
    await a.shot(file)
    return []
  })
}

;(async () => {
  srv = await servePage()
  const fails: string[] = []
  const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
  try {
    const one = await battle('screenshot', process.env.BATTLE || 'seed=4&k=5&ff=90', W, H, 8)
    fails.push(...one.f)
    const lands: [string, string][] = [
      ['frost', 'seed=11&biome=frost&level=1&k=5&ff=60'],
      ['fen', 'seed=12&biome=fen&level=2&k=4&ff=60'],
      ['ember', 'seed=13&biome=ember&level=3&k=5&ff=60'],
      ['dunes', 'seed=14&biome=dunes&level=4&k=4&ff=60'],
    ]
    const quads: string[] = []
    for (const [n, hash] of lands) {
      const q = await battle('land-' + n, hash, W / 2, H / 2, 5)
      fails.push(...q.f)
      quads.push(q.file)
    }
    const go = path.join(tmp, 'game-over.png')
    try {
      fails.push(...(await gameOver(go)))
    } catch (e) {
      fails.push('game over: ' + message(e))
    }
    const lb = path.join(tmp, 'leaderboard.png')
    fails.push(...(await leaderboard(lb)))
    if (!fails.length) {
      jpg([one.file], path.join(MEDIA, 'screenshot.jpg'))
      jpg(quads, path.join(MEDIA, 'biomes.jpg'))
      jpg([go], path.join(MEDIA, 'game-over.jpg'))
      jpg([lb], path.join(MEDIA, 'leaderboard.jpg'))
    }
  } catch (e) {
    fails.push(message(e))
  }
  console.log('%s', fails.length ? fails.join('\n') : 'ok')
  console.error('previews: %s', tmp)
  await srv.close()
  process.exit(fails.length ? 1 : 0)
})()
