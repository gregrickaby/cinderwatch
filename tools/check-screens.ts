// Screens check: the start screen holds the first wave until Start; the cleared screen holds the next battlefield.
// With a saved run, the start screen also offers Continue.
// Usage: node tools/check-screens.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. URL=<address> checks a page that is already there.
import { launchChrome } from './chrome.ts'
import { servePage, type Served } from './serve.ts'
let srv: Served | undefined
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fails: string[] = []

const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  a: { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, text: 'a' },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
}
type Key = keyof typeof KEYS

interface Api {
  ev: <T = unknown>(e: string) => Promise<T>
  click: (x: number, y: number) => Promise<void>
  tap: (x: number, y: number) => Promise<void>
  key: (name: Key, repeat?: boolean, shift?: boolean) => Promise<void>
  move: (x: number, y: number) => Promise<void>
  wheel: (x: number, y: number) => Promise<void>
  start: () => Promise<{ x: number; y: number; w: number; h: number }>
  ck: (c: unknown, m: string) => void
}
interface Opts {
  phone?: boolean
  size?: [number, number]
  /** Loads the page without `#seed`, so the save is in play. */
  plain?: boolean
  /** Plants a saved run before the game loads. */
  save?: boolean
}

const PLANT = `localStorage.setItem('cinderwatch.run', JSON.stringify({ v: 1, level: 2, boardSeed: 321, boardIndex: 2, biomeStart: 1, press: 1.2, run: 2, cleared: 9, used: false }))`
// A gamepad the check presses by setting __pad.buttons[i].pressed.
const PAD = `window.__pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.__pad]`

// A page that reloads itself after a lost WebGL context (several Chromes share one GPU) loses its state, so that attempt is thrown away and run once more.
const SLOTS = 5
let busy = 0
const waiting: (() => void)[] = []
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (busy >= SLOTS) await new Promise<void>((r) => waiting.push(r))
  busy++
  try {
    return await f()
  } finally {
    busy--
    waiting.shift()?.()
  }
}

async function group(
  name: string,
  hash: string,
  opts: Opts,
  body: (api: Api) => Promise<void>,
): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    const r = await slot(() => tryGroup(name, hash, opts, body))
    if (r.reloaded && attempt < 1) {
      console.error(name + ': page reloaded, running the group again')
      continue
    }
    if (r.reloaded) r.mine.push(name + ': page reloaded twice')
    fails.push(...r.mine)
    return
  }
}

async function tryGroup(
  name: string,
  hash: string,
  opts: Opts,
  body: (api: Api) => Promise<void>,
): Promise<{ mine: string[]; reloaded: boolean }> {
  const mine: string[] = []
  let reloaded = false
  const [w, h] = opts.size ?? (opts.phone ? [390, 844] : [1440, 900])
  const page = await launchChrome({
    flags: GL.concat([
      '--window-size=' + w + ',' + h,
      '--force-device-scale-factor=' + (opts.phone ? '3' : '1'),
    ]),
  })
  try {
    const send = page.send
    const ev = async <T>(e: string) => {
      const r = await send('Runtime.evaluate', {
        expression: e,
        returnByValue: true,
        awaitPromise: true,
      })
      if (r.result!.exceptionDetails)
        throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
      return r.result!.result.value as T
    }
    await send('Runtime.enable')
    await send('Page.enable')
    if (opts.phone || opts.size) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: h,
        deviceScaleFactor: opts.phone ? 3 : 1,
        mobile: !!opts.phone,
        screenOrientation:
          w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 },
      })
    }
    if (opts.phone) {
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      await send('Emulation.setEmitTouchEventsForMouse', { enabled: false })
    }
    if (opts.save)
      await send('Page.addScriptToEvaluateOnNewDocument', { source: PLANT + ';' + PAD })
    await send('Page.navigate', { url: srv!.url + (opts.plain ? '#' : '#seed=4&') + hash })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch (e) {
        if (page.closed) throw e
      }
    }
    const mouse = (type: string, x: number, y: number, o: Record<string, unknown> = {}) =>
      send(
        'Input.dispatchMouseEvent',
        Object.assign({ type, x, y, button: 'none', buttons: 0, clickCount: 0 }, o),
      )
    const api: Api = {
      ev,
      click: async (x, y) => {
        await mouse('mouseMoved', x, y)
        await sleep(60)
        await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 })
        await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 })
      },
      tap: async (x, y) => {
        const p = [{ x, y, id: 0 }]
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p })
        await sleep(60)
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      },
      key: async (k, repeat = false, shift = false) => {
        const o = { ...KEYS[k], modifiers: shift ? 8 : 0 }
        await send('Input.dispatchKeyEvent', { type: 'keyDown', autoRepeat: repeat, ...o })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...o })
      },
      move: async (x, y) => {
        await mouse('mouseMoved', x, y)
      },
      wheel: async (x, y) => {
        await mouse('mouseWheel', x, y, { deltaX: 0, deltaY: -240 })
      },
      start: async () => {
        for (let i = 0; i < 40; i++) {
          const r = await ev<{ x: number; y: number; w: number; h: number } | null>(
            `(() => { const r = __cw.UI.hud.find((q) => q.id === 'start'); const d = __cw.R.dpr || 1; return r ? { x: r.x / d, y: r.y / d, w: r.w / d, h: r.h / d } : null })()`,
          )
          if (r) return r
          await sleep(250)
        }
        throw new Error('no START button on screen')
      },
      ck: (c, m) => {
        if (!c) mine.push(name + ': ' + m)
      },
    }
    await body(api)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (msg.includes('__cw is not defined')) reloaded = true
    mine.push(name + ': ' + msg)
  } finally {
    await page.close()
  }
  return { mine, reloaded }
}

interface LoadView {
  name: string
  w: number
  h: number
  dpr: number
  mobile: boolean
}
// The loading screen: CPU throttled so it lasts, sampled through window.__load.
// SHOTS=<dir> saves a screenshot taken mid-load.
async function loadingGroup(v: LoadView) {
  const name = 'loading-' + v.name
  const page = await launchChrome({
    flags: GL.concat(['--window-size=' + v.w + ',' + v.h, '--force-device-scale-factor=' + v.dpr]),
  })
  try {
    const send = page.send
    const ev = async <T>(e: string) => {
      const r = await send('Runtime.evaluate', { expression: e, returnByValue: true })
      return r.result!.result?.value as T
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width: v.w,
      height: v.h,
      deviceScaleFactor: v.dpr,
      mobile: v.mobile,
    })
    await send('Emulation.setCPUThrottlingRate', { rate: process.env.SHOTS ? 20 : 4 })
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__loadLog = []; (function s() { const l = window.__load; if (l && !document.getElementById('load') === false) { const a = window.__loadLog, t = a[a.length - 1]; if (!t || t.pct !== l.pct || t.label !== l.label) { a.push({ pct: l.pct, label: l.label }); const c = document.querySelector('#load canvas'); if (c && l.pct >= 30 && !window.__loadShot) window.__loadShot = c.toDataURL(); if (c && !window.__loadBox) { const r = c.getBoundingClientRect(), g = c.getContext('2d'), n = Math.ceil(4 * devicePixelRatio), d = g.getImageData(0, c.height - n, c.width, n).data; let blank = true; for (let i = 3; i < d.length; i += 4) if (d[i]) blank = false; window.__loadBox = { l: r.left, t: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight, blank } } } } setTimeout(s, 0) })()`,
    })
    await send('Page.navigate', { url: srv!.url + '#seed=4&screens=1' })
    let seen: { pct: number; label: string }[] = []
    let gone = false,
      shot = false
    for (let i = 0; i < 400 && !gone; i++) {
      const r = await ev<string>(
        `JSON.stringify({ l: window.__load || null, gone: !document.getElementById('load') })`,
      )
      if (r) {
        const o = JSON.parse(r) as { l: { pct: number; label: string } | null; gone: boolean }
        if (o.l && !o.gone) {
          const last = seen[seen.length - 1]
          if (!last || last.pct !== o.l.pct || last.label !== o.l.label) seen.push({ ...o.l })
          if (!shot && process.env.SHOTS && o.l.pct >= 40 && o.l.pct < 95) {
            shot = true
            const png = await send('Page.captureScreenshot', { format: 'png' })
            const fs = await import('node:fs')
            fs.mkdirSync(process.env.SHOTS, { recursive: true })
            fs.writeFileSync(
              process.env.SHOTS + '/' + name + '-page.png',
              Buffer.from(png.result!.data as string, 'base64'),
            )
          }
        }
        gone = o.gone && !!o.l
      }
      await sleep(30)
    }
    const ck = (c: unknown, m: string) => {
      if (!c) fails.push(name + ': ' + m)
    }
    seen = JSON.parse(await ev<string>('JSON.stringify(window.__loadLog)'))
    const shotData = await ev<string>('window.__loadShot || ""')
    if (process.env.SHOTS && shotData) {
      const fs = await import('node:fs')
      fs.mkdirSync(process.env.SHOTS, { recursive: true })
      fs.writeFileSync(
        process.env.SHOTS + '/' + name + '.png',
        Buffer.from(shotData.split('|')[0]!.split(',')[1]!, 'base64'),
      )
    }
    const box = await ev<{
      l: number
      t: number
      r: number
      b: number
      w: number
      h: number
      blank: boolean
    } | null>('window.__loadBox || null')
    ck(box, 'no canvas box sampled')
    if (box) {
      ck(
        box.l >= 0 && box.t >= 0 && box.r <= box.w && box.b <= box.h,
        'canvas is outside the viewport',
      )
      ck(box.blank, 'the bottom of the loading canvas is not blank (text clipped)')
    }
    ck(
      seen.every((p, i) => i === 0 || p.pct - seen[i - 1]!.pct <= 30),
      'progress jumped more than 30 points: ' + seen.map((p) => p.pct).join(','),
    )
    ck(gone, '#load never went away')
    ck(seen.length >= 3, 'only ' + seen.length + ' progress samples')
    ck(
      seen.every((p, i) => i === 0 || p.pct >= seen[i - 1]!.pct),
      'progress went down: ' + seen.map((p) => p.pct).join(','),
    )
    ck(new Set(seen.map((p) => p.label)).size >= 3, 'label changed fewer than 3 times')
    ck((await ev<number>('window.__load.pct')) === 100, 'did not end at 100')
    for (let i = 0; i < 40 && !(await ev<boolean>('!!(window.__cw && __cw.G.B)')); i++)
      await sleep(100)
    ck(
      (await ev<string>('__cw.screen.kind')) === 'start' &&
        !(await ev<boolean>('!!document.getElementById("load")')),
      'the start screen did not follow the loading screen',
    )
  } catch (e) {
    fails.push(name + ': ' + (e instanceof Error ? e.message : String(e)))
  } finally {
    await page.close()
  }
}

const STATE = `JSON.stringify({ kind: __cw.screen.kind, k: __cw.G.k, nextIn: +__cw.G.nextIn.toFixed(2), manual: __cw.UI.manual, towers: __cw.G.towers.length, phase: __cw.G.phase, cam: [__cw.CAM.zoom, __cw.CAM.mzoom, __cw.CAM.man, __cw.CAM.mx, __cw.CAM.mz] })`
interface State {
  kind: string
  k: number
  nextIn: number
  manual: boolean
  towers: number
  phase: string
  cam: unknown[]
}
const state = async (a: Api) => JSON.parse(await a.ev<string>(STATE)) as State

async function started(a: Api, how: string) {
  await sleep(1800)
  const s = await state(a)
  a.ck(s.kind === 'none', how + ': screen still up')
  a.ck(s.k === 1, how + ': first wave did not start (k ' + s.k + ')')
  a.ck(!s.manual, how + ': Start took command')
  const n = await a.ev<number>('__cw.audio.sting')
  a.ck(n === 1, how + ': start sting played ' + n + ' times')
  const au = await a.ev<{ ready: boolean; sample: string; stingSampled: number }>('__cw.audio')
  a.ck(au.ready, how + ': audio not running after Start')
  a.ck(au.sample === 'decoded', how + ': sting recording is ' + au.sample)
  a.ck(au.stingSampled === 1, how + ': the recorded sting played ' + au.stingSampled + ' times')
}

// Paused, a cleared screen under AI command neither counts down nor starts; a key held when it appears stops panning.
async function pausedGroup() {
  await group('cleared-paused', 'screens=1', {}, async (a) => {
    await a.key('Enter')
    await sleep(1500)
    await a.ev(
      `__cw.UI.setManual(false); __cw.UI.keys.add('ArrowRight'); __cw.setPhase('clear'); 1`,
    )
    await sleep(4200)
    a.ck((await a.ev<string>('__cw.screen.kind')) === 'cleared', 'cleared screen not up at 4 s')
    a.ck((await a.ev<number>('__cw.UI.keys.size')) === 0, 'a held key stayed down under the screen')
    await a.ev('__cw.G.paused = true; 1')
    await sleep(300)
    const t0 = await a.ev<number>('__cw.screen.t')
    await sleep(11000)
    const t1 = await a.ev<number>('__cw.screen.t')
    a.ck(Math.abs(t1 - t0) < 0.1, 'paused countdown ran ' + (t1 - t0).toFixed(1) + ' s')
    a.ck((await a.ev<string>('__cw.G.phase')) === 'clear', 'paused cleared screen continued')
    await a.ev('__cw.G.paused = false; 1')
    await sleep(2000)
    const t2 = await a.ev<number>('__cw.screen.t')
    a.ck(
      t2 - t1 > 1.2 && t2 - t1 < 4,
      'countdown after unpause moved ' + (t2 - t1).toFixed(1) + ' s',
    )
    a.ck((await a.ev<string>('__cw.screen.kind')) === 'cleared', 'screen gone after unpause')
  })
}

// Without WebGL 2 the loader draws the failure message with the pixel font and sets the live region.
async function noWebglGroup() {
  let thrown = 0
  const page = await launchChrome({
    flags: ['--headless=new', '--disable-3d-apis', '--window-size=390,844'],
    onEvent: (m) => {
      if (m.method === 'Runtime.exceptionThrown') thrown++
    },
  })
  try {
    const send = page.send
    const ev = async <T>(e: string) => {
      const r = await send('Runtime.evaluate', { expression: e, returnByValue: true })
      return r.result!.result?.value as T
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 3,
      mobile: true,
    })
    await send('Page.navigate', { url: srv!.url + '#seed=4' })
    let text = ''
    for (let i = 0; i < 60 && !text.includes('could not start'); i++) {
      await sleep(250)
      text =
        (await ev<string>(`document.querySelector('#load [role=status]')?.textContent || ''`)) ?? ''
    }
    const bad = (m: string) => fails.push('no-webgl: ' + m)
    if (!text.includes('could not start')) return bad('live region has no message (' + text + ')')
    const info = await ev<{ red: number; right: number; w: number } | null>(
      `(() => { const c = document.querySelector('#load canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 120 && d[i + 3]) red++; return { red, right: c.getBoundingClientRect().right, w: innerWidth } })()`,
    )
    if (!info) return bad('no loader canvas')
    if (info.red < 100) bad('message not drawn on the canvas (' + info.red + ' red px)')
    if (info.right > info.w) bad('message canvas is wider than the screen')
    if (thrown) bad(thrown + ' unhandled exception(s)')
  } finally {
    await page.close()
  }
}

async function clearedGroup(name: string, ai: boolean, press: boolean) {
  await group(name, 'screens=1', {}, async (a) => {
    await a.key('Enter')
    await sleep(1500)
    await a.ev(
      `__cw.UI.setManual(${!ai}); window.__ph = []; setInterval(() => { const p = __cw.G.phase; if (__ph[__ph.length - 1] !== p) __ph.push(p) }, 30); __cw.setPhase('clear'); 1`,
    )
    const t0 = Date.now()
    const phase = () => a.ev<string>('__cw.G.phase')
    const sting = () => a.ev<number>('__cw.audio.sting')
    if (press) {
      await sleep(4200)
      a.ck((await a.ev<string>('__cw.screen.kind')) === 'cleared', 'cleared screen not up at 4 s')
      await a.key('Enter')
      await a.key('Enter', true)
      await sleep(600)
      a.ck((await phase()) !== 'clear', 'Start at 3 s did not continue')
      a.ck((await sting()) === 2, 'cleared Start sting played ' + ((await sting()) - 1) + ' times')
      await sleep(3000)
      const n = await a.ev<number>(`__ph.filter((p) => p === 'crumble').length`)
      a.ck(n === 1, 'continued ' + n + ' times')
      return
    }
    if (!ai) {
      await sleep(15000)
      a.ck((await phase()) === 'clear', 'player in command continued without Start')
      a.ck((await a.ev<string>('__cw.screen.kind')) === 'cleared', 'screen gone while waiting')
      a.ck((await sting()) === 1, 'sting played with no Start on the cleared screen')
      return
    }
    let left = 0
    while (Date.now() - t0 < 22000) {
      if ((await phase()) !== 'clear') {
        left = (Date.now() - t0) / 1000
        break
      }
      await sleep(100)
    }
    await sleep(600)
    a.ck(
      (await sting()) === 2,
      'countdown end sting count ' + ((await sting()) - 1) + ' on cleared',
    )
    a.ck(left > 12, 'AI continued too early (' + left.toFixed(1) + ' s)')
    a.ck(left > 0 && left < 20, 'AI did not continue by itself')
    a.ck(
      (await a.ev<number>(`__ph.filter((p) => p === 'crumble').length`)) === 1,
      'AI continued more than once',
    )
  })
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}
// The buttons, and everything drawn as an image (text and icons) over the last full clear, in canvas pixels.
const LAYOUT = `new Promise((done) => { const c = __cw.UI.ctx, real = c.drawImage, drawn = [], wipe = c.clearRect; c.clearRect = function () { drawn.length = 0; return wipe.apply(this, arguments) }; c.drawImage = function (img, x, y, w, h) { drawn.push({ x, y, w: w ?? img.width, h: h ?? img.height }); return real.apply(this, arguments) }; requestAnimationFrame(() => requestAnimationFrame(() => { drawn.length = 0; requestAnimationFrame(() => { c.drawImage = real; c.clearRect = wipe; const pick = (id) => __cw.UI.hud.find((q) => q.id === id) || null; done({ drawn, a: pick('continue'), b: pick('start'), W: c.canvas.width, H: c.canvas.height, k: Math.max(1, Math.round(__cw.R.dpr || 1)) }) }) })) })`
interface Layout {
  drawn: Box[]
  a: Box | null
  b: Box | null
  W: number
  H: number
  k: number
}

const meets = (p: Box, q: Box) =>
  p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
const within = (p: Box, q: Box) =>
  p.x >= q.x && p.y >= q.y && p.x + p.w <= q.x + q.w && p.y + p.h <= q.y + q.h

async function buttons(a: Api) {
  await a.start()
  const l = await a.ev<Layout>(LAYOUT)
  if (!l.a || !l.b) throw new Error('CONTINUE or START is missing')
  const d = await a.ev<number>('__cw.R.dpr || 1')
  const mid = (r: Box) => [(r.x + r.w / 2) / d, (r.y + r.h / 2) / d] as const
  return { l, cont: mid(l.a), start: mid(l.b) }
}

function layoutGroup(name: string, hash: string, opts: Opts) {
  return group('layout-' + name, hash, { ...opts, plain: true, save: true }, async (a) => {
    const { l } = await buttons(a)
    const screen = { x: 0, y: 0, w: l.W, h: l.H }
    const [p, q] = [l.a!, l.b!]
    a.ck(within(p, screen) && within(q, screen), 'a button is outside the screen')
    a.ck(!meets(p, q), 'the buttons overlap')
    a.ck(p.h === q.h, 'the buttons differ in height')
    if (opts.phone) a.ck(p.h >= 44 * l.k, 'a button is under 44 px tall')
    for (const r of l.drawn) {
      a.ck(within(r, screen), 'drawn off the screen at ' + r.x + ',' + r.y)
      // The focus ring reaches 4 units past a button.
      for (const [b, pad] of [
        [p, 4 * l.k],
        [q, 0],
      ] as const) {
        const area = { x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }
        a.ck(!meets(r, area) || within(r, b), 'text or an icon overlaps a button at ' + r.y)
      }
    }
  })
}

// Each way of pressing a button, on its own page load.
function pressGroup(
  name: string,
  want: 'continue' | 'start',
  opts: Opts,
  press: (a: Api, at: Awaited<ReturnType<typeof buttons>>) => Promise<void>,
) {
  return group(name, 'noscale=1', { ...opts, plain: true, save: true }, async (a) => {
    await press(a, await buttons(a))
    await sleep(900)
    const got = await a.ev<{ kind: string; phase: string; used: boolean | null; sting: number }>(
      `(() => { const t = localStorage.getItem('cinderwatch.run'); return { kind: __cw.screen.kind, phase: __cw.G.phase, used: t && JSON.parse(t).used, sting: __cw.audio.sting } })()`,
    )
    a.ck(got.kind === 'none', 'the start screen stayed up')
    if (want === 'continue') {
      a.ck(got.used === true, 'the save was not used')
      a.ck(got.phase !== 'play', 'did not leave for the saved battlefield')
    } else {
      a.ck(got.used === null, 'the save was not deleted')
      a.ck(got.phase === 'play', 'Start left the battlefield')
    }
    // A gamepad press alone does not let the browser play audio.
    if (!name.startsWith('pad-'))
      a.ck(got.sting === 1, 'the start sting played ' + got.sting + ' times')
  })
}

async function padPress(a: Api, button: number) {
  await a.ev(`__pad.buttons[${button}].pressed = true`)
  await sleep(200)
  await a.ev(`__pad.buttons[${button}].pressed = false`)
  await sleep(200)
}

function continueGroups() {
  const phone = { phone: true }
  return [
    layoutGroup('desktop', 'desk=1', { size: [1280, 800] }),
    layoutGroup('phone', '', { ...phone, size: [390, 844] }),
    layoutGroup('sideways', '', { ...phone, size: [844, 390] }),
    layoutGroup('small', '', { ...phone, size: [320, 568] }),
    layoutGroup('small-sideways', '', { ...phone, size: [568, 320] }),
    layoutGroup('small-challenge', 'vs=ABC-12', { ...phone, size: [320, 568] }),
    pressGroup('click-continue', 'continue', {}, (a, at) => a.click(...at.cont)),
    pressGroup('click-start', 'start', {}, (a, at) => a.click(...at.start)),
    pressGroup('tap-continue', 'continue', phone, (a, at) => a.tap(...at.cont)),
    pressGroup('tap-start', 'start', phone, (a, at) => a.tap(...at.start)),
    pressGroup('enter-continue', 'continue', {}, (a) => a.key('Enter')),
    pressGroup('space-continue', 'continue', {}, (a) => a.key('Space')),
    pressGroup('arrow-start', 'start', {}, async (a) => {
      await a.key('ArrowRight')
      await a.key('Enter')
    }),
    pressGroup('arrow-back', 'continue', {}, async (a) => {
      await a.key('ArrowDown')
      await a.key('ArrowUp')
      await a.key('Enter')
    }),
    pressGroup('left-start', 'start', {}, async (a) => {
      await a.key('ArrowLeft')
      await a.key('Space')
    }),
    pressGroup('held-arrow', 'continue', {}, async (a) => {
      await a.key('ArrowRight')
      await a.key('ArrowLeft')
      await a.key('ArrowLeft', true)
      await a.key('Enter')
    }),
    pressGroup('tab-start', 'start', {}, async (a) => {
      await a.key('Tab')
      await a.key('Space')
    }),
    pressGroup('shift-tab-back', 'continue', {}, async (a) => {
      await a.key('Tab')
      await a.key('Tab', false, true)
      await a.key('Enter')
    }),
    pressGroup('hover-start', 'start', {}, async (a, at) => {
      await a.move(...at.start)
      await sleep(300)
      await a.key('Enter')
    }),
    pressGroup('pad-continue', 'continue', {}, (a) => padPress(a, 0)),
    pressGroup('pad-start', 'start', {}, async (a) => {
      await padPress(a, 15)
      await padPress(a, 0)
    }),
    group('no-save', 'noscale=1', { plain: true }, async (a) => {
      await a.start()
      a.ck(
        !(await a.ev<boolean>(`__cw.UI.hud.some((q) => q.id === 'continue')`)),
        'CONTINUE shows with no save',
      )
    }),
    group('refused', 'noscale=1', { plain: true, save: true }, async (a) => {
      const at = await buttons(a)
      await a.ev(`localStorage.removeItem('cinderwatch.run')`)
      await a.click(...at.cont)
      await sleep(600)
      a.ck((await a.ev<string>('__cw.screen.kind')) === 'start', 'the start screen closed')
      a.ck(
        !(await a.ev<boolean>(`__cw.UI.hud.some((q) => q.id === 'continue')`)),
        'CONTINUE stayed after it was refused',
      )
    }),
  ]
}

;(async () => {
  srv = await servePage()
  await Promise.all([
    ...continueGroups(),
    group('hold', 'screens=1', {}, async (a) => {
      const s0 = await state(a)
      a.ck(s0.kind === 'start', 'no start screen on load')
      a.ck(
        (await a.ev<boolean>(
          `(() => { const t = __cw.totals; return !t.slain && !t.gold && !t.time && !t.livesLost })()`,
        )) === true,
        'totals not zero on load',
      )
      const c0 = await a.ev<number>('__cw.audio.crackle')
      const field = `JSON.stringify([__cw.G.lives, __cw.G.gold, __cw.G.mons.map((m) => [m.s, m.x, m.z])])`
      await sleep(1000)
      const f0 = await a.ev<string>(field)
      a.ck(JSON.parse(f0)[2].length > 0, 'no monsters to watch on load')
      await sleep(9000)
      a.ck(
        (await a.ev<string>(field)) === f0,
        'monsters, lives or gold moved under the start screen',
      )
      const s1 = await state(a)
      if (await a.ev<boolean>('__cw.audio.ready'))
        a.ck(
          (await a.ev<number>('__cw.audio.crackle')) > c0,
          'no crackle scheduled while the start song played',
        )
      a.ck(s1.k === 0, 'a wave started under the start screen')
      a.ck(s1.nextIn === s0.nextIn, 'wave timer ran under the start screen')
      a.ck(s1.towers === 0, 'a tower was built under the start screen')
      const r = await a.start()
      await a.click(100, 100)
      await a.click(r.x + r.w / 2, r.y - 120)
      await a.key('a')
      await a.wheel(700, 400)
      await sleep(400)
      const s2 = await state(a)
      a.ck(s2.kind === 'start', 'other input closed the start screen')
      a.ck(JSON.stringify(s2.cam) === JSON.stringify(s1.cam), 'camera moved under the start screen')
      a.ck(!s2.manual && s2.towers === 0 && s2.k === 0, 'other input changed the game')
    }),
    group('click', 'screens=1', {}, async (a) => {
      const r = await a.start()
      const d0 = await a.ev<string>(`JSON.stringify(__cw.G.mons.map((m) => [m.s, m.x, m.z]))`)
      await a.click(r.x + r.w / 2, r.y + r.h / 2)
      await started(a, 'click')
      a.ck(
        (await a.ev<string>(
          `JSON.stringify(__cw.G.mons.map((m) => [m.s, m.x, m.z]).slice(0, ${JSON.parse(d0).length}))`,
        )) !== d0,
        'monsters did not move after Start',
      )
      const sold = await a.ev<{ ok: boolean; paid: number; earned: number }>(
        `(() => { __cw.build(0, __cw.TOWER_KINDS[0], 0); const t = __cw.G.towers[0], g0 = __cw.totals.gold, gold0 = __cw.G.gold; const ok = __cw.sellTower(t); return { ok, paid: __cw.G.gold - gold0, earned: __cw.totals.gold - g0 } })()`,
      )
      a.ck(sold.ok && sold.paid > 0, 'sell paid nothing')
      a.ck(sold.earned === 0, 'a sell raised gold earned by ' + sold.earned)
    }),
    group('enter', 'screens=1', {}, async (a) => {
      await a.key('Enter')
      await a.key('Enter', true)
      await a.key('Enter', true)
      await started(a, 'Enter')
      a.ck((await state(a)).k === 1, 'held Enter did more than start')
    }),
    group('space', 'screens=1', {}, async (a) => {
      await a.key('Space')
      await started(a, 'Space')
    }),
    group('touch', 'screens=1', { phone: true }, async (a) => {
      const r = await a.start()
      a.ck(r.h >= 44, 'START is ' + r.h.toFixed(0) + ' px tall')
      await a.tap(r.x + r.w / 2, r.y + r.h / 2)
      await started(a, 'tap')
    }),
    group('off', 'screens=0', {}, async (a) => {
      await sleep(1800)
      const s = await state(a)
      a.ck(s.kind === 'none' && s.k === 1, 'screens=0 still showed the start screen')
    }),
    group('manual', 'manual=1', {}, async (a) => {
      a.ck((await state(a)).kind === 'none', 'manual=1 showed the start screen')
    }),
    loadingGroup({ name: 'desktop', w: 1440, h: 900, dpr: 1, mobile: false }),
    loadingGroup({ name: 'phone', w: 390, h: 844, dpr: 3, mobile: true }),
    loadingGroup({ name: 'landscape', w: 844, h: 390, dpr: 3, mobile: true }),
    clearedGroup('cleared-player', false, false),
    clearedGroup('cleared-ai', true, false),
    clearedGroup('cleared-start', true, true),
    pausedGroup(),
    noWebglGroup(),
  ])
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
