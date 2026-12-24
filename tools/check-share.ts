// Share check: the SHARE SCORE and INVITE buttons on the game over screen, the share picker, the fallbacks, and challenge links in the title.
// Share, clipboard and the native bridge are stubbed in the page, and fetch is stubbed so nothing reaches the live board. Input is real pointer, touch and key events.
// Usage: SHOTS=<dir> node tools/check-share.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. URL=<address> checks a page that is already served.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type CdpMessage, type CdpRemoteObject } from './devtools.ts'
import { launchChrome } from './chrome.ts'
import { colorBox } from './hud-pixels.ts'
import { inParallel, type Case } from './parallel.ts'
import { servePage, type Served } from './serve.ts'
let srv: Served | undefined
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'cinderwatch-share-shots')
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
interface Rect {
  x: number
  y: number
  w: number
  h: number
}
interface IdRect extends Rect {
  id: string
}
interface LbState {
  mode: string
  blink?: boolean
  name: string
  msg: string
  cursor: number
  over?: boolean
  sending: boolean
  shareMsg: string
  shareBusy: boolean
  shareButtons: boolean
  saved: string
  rows: { label: string; name: string }[] | null
}
interface Shared {
  via: string
  active: boolean
  sync: boolean
  text: string
  url: string
  payload: string
  type: string
}
interface ShareCfg {
  share: 'ok' | 'abort' | 'fail' | 'hang' | 'none'
  copy: 'ok' | 'fail' | 'none'
  native?: boolean
}
interface Layout {
  W: number
  H: number
  dpr: number
  touch: boolean
  safe: [number, number, number, number]
  rects: IdRect[]
}
type Remote = CdpRemoteObject & { objectId?: string }
interface Api {
  ev: (e: string) => Promise<unknown>
  call: (fn: string, ...args: unknown[]) => Promise<unknown>
  tick: (n: number, dt?: number) => Promise<unknown>
  state: () => Promise<LbState>
  cfg: (c: ShareCfg) => Promise<unknown>
  shares: () => Promise<Shared[]>
  rect: (rid: string) => Promise<Rect | null>
  send: (method: string, params?: Record<string, unknown>) => Promise<CdpMessage>
  press: (
    key: string,
    code: string,
    vk: number,
    modifiers?: number,
    repeat?: boolean,
  ) => Promise<void>
  key: (key: string) => Promise<void>
  dpr: number
  touch: boolean
  tapAt: (dx: number, dy: number) => Promise<void>
  tap: (rid: string) => Promise<void>
  shot: (name: string) => Promise<void>
}
const STUB = `(() => {
  window.__posts = []
  window.__shares = []
  window.__clip = []
  window.__cfg = { share: 'ok', copy: 'ok' }
  window.__inEvent = false
  const wrapped = new WeakMap()
  const INPUT = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'keydown', 'keyup']
  const addL = EventTarget.prototype.addEventListener
  const removeL = EventTarget.prototype.removeEventListener
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if (typeof fn !== 'function' || !INPUT.includes(type)) return addL.call(this, type, fn, opts)
    if (!wrapped.has(fn))
      wrapped.set(fn, function (e) {
        const was = window.__inEvent
        window.__inEvent = true
        try {
          return fn.call(this, e)
        } finally {
          window.__inEvent = was
        }
      })
    return addL.call(this, type, wrapped.get(fn), opts)
  }
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    return removeL.call(this, type, wrapped.get(fn) || fn, opts)
  }
  const note = (via, a) =>
    window.__shares.push(Object.assign({ via, active: navigator.userActivation.isActive, sync: window.__inEvent }, a))
  const real = window.fetch.bind(window)
  const full = location.hash.includes('full=1')
  const board = full
    ? Array.from({ length: 10 }, (_, i) => ({ name: 'AB' + String.fromCharCode(65 + i), wave: 400 - i * 10 }))
    : [{ name: 'ASH', wave: 12 }, { name: 'EMB', wave: 9 }, { name: 'CIN', wave: 5 }]
  window.fetch = async (u, o) => {
    if (!String(u).endsWith('/scores')) return real(u, o)
    if (o && o.method === 'POST') {
      const b = JSON.parse(o.body)
      window.__posts.push(b)
      if (window.__holdPost) await new Promise((r) => (window.__release = r))
      if (window.__failPost) return new Response('{}', { status: 500 })
      return new Response(JSON.stringify({ scores: [...board, b].sort((x, y) => y.wave - x.wave) }), { status: 200 })
    }
    return new Response(JSON.stringify({ scores: board }), { status: 200 })
  }
  window.__setCfg = (c) => {
    window.__cfg = c
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: c.share === 'none' ? undefined : (d) => {
        note('share', { text: d.text, url: d.url })
        if (c.share === 'abort') return Promise.reject(new DOMException('canceled', 'AbortError'))
        if (c.share === 'fail') return Promise.reject(new DOMException('no', 'NotAllowedError'))
        if (c.share === 'hang') return new Promise(() => {})
        return Promise.resolve()
      },
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: c.copy === 'none' ? undefined : {
        writeText: (t) => {
          note('clip', { text: t })
          return c.copy === 'fail' ? Promise.reject(new Error('denied')) : Promise.resolve()
        },
      },
    })
    window.cinderShare = c.native ? { postMessage: (p) => note('native', { payload: p, type: typeof p }) } : undefined
  }
  window.__setCfg(window.__cfg)
})()`
const KEYS: Record<string, number> = {
  ArrowUp: 38,
  ArrowDown: 40,
  ArrowLeft: 37,
  ArrowRight: 39,
  Enter: 13,
  Escape: 27,
}

/** A window's pointer, pixel ratio and safe area insets in CSS px. */
interface Screen {
  mouse?: boolean
  ratio?: number
  insets?: { top: number; bottom: number }
}

async function run(
  hash: string,
  w: number,
  h: number,
  body: (api: Api) => Promise<string[]>,
  { mouse = false, ratio, insets }: Screen = {},
) {
  const touch = !mouse && (w < 600 || h < 500),
    dpr = ratio ?? (touch ? 3 : 1)
  const errs: string[] = []
  const page = await launchChrome({
    flags: GL.concat(['--window-size=' + w + ',' + h, '--force-device-scale-factor=1']),
    onEvent: (m) => {
      if (m.method === 'Runtime.exceptionThrown')
        errs.push(
          m.params!.exceptionDetails!.exception?.description || m.params!.exceptionDetails!.text,
        )
    },
  })
  try {
    const send = page.send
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
      deviceScaleFactor: dpr,
      mobile: touch,
    })
    if (touch) {
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      await send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' })
    }
    if (insets)
      await send('Emulation.setSafeAreaInsetsOverride', {
        insets: { left: 0, right: 0, ...insets },
      })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB })
    await send('Page.navigate', {
      url:
        srv!.url +
        '#seed=1&manual=1&noscale=1&' +
        (touch ? hash.replace('desk=1', 'desk=0') : hash),
    })
    for (let i = 0; i < 120; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch (e) {
        if (page.closed) throw e
      }
    }
    if (insets) {
      const [, top, , bottom] = (await ev('__cw.R.safe')) as number[]
      if (top !== insets.top * dpr || bottom !== insets.bottom * dpr)
        throw new Error('safe area insets not applied: top ' + top + ', bottom ' + bottom)
    }
    const api: Api = {
      ev,
      call,
      // advance the game n steps and redraw the HUD
      tick: (n: number, dt = 1 / 30) =>
        call(
          'function (n, dt) { for (let i = 0; i < n; i++) __cw.tick(dt, false); __cw.tick(0.0001, true) }',
          n,
          dt,
        ),
      state: () => ev('__cw.UI.lbState()') as Promise<LbState>,
      cfg: (c: ShareCfg) => call('function (c) { return __setCfg(c) }', c),
      shares: () => ev('__shares') as Promise<Shared[]>,
      rect: async (rid: string) => {
        const hud = (await ev(
          '__cw.UI.hud.map((r) => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h }))',
        )) as IdRect[]
        const r = hud.find((q) => q.id === rid)
        return r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null
      },
      send,
      press: async (key: string, code: string, vk: number, modifiers = 0, repeat = false) => {
        await send('Input.dispatchKeyEvent', {
          type: 'rawKeyDown',
          key,
          code,
          windowsVirtualKeyCode: vk,
          modifiers,
          autoRepeat: repeat,
        })
        await send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key,
          code,
          windowsVirtualKeyCode: vk,
          modifiers,
        })
        await sleep(300)
        await api.tick(1)
      },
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
      dpr,
      touch,
      tapAt: async (dx: number, dy: number) => {
        const x = Math.round(dx / dpr),
          y = Math.round(dy / dpr)
        if (touch) {
          await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
          await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        } else {
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
          await send('Input.dispatchMouseEvent', {
            type: 'mousePressed',
            x,
            y,
            button: 'left',
            clickCount: 1,
          })
          await send('Input.dispatchMouseEvent', {
            type: 'mouseReleased',
            x,
            y,
            button: 'left',
            clickCount: 1,
          })
        }
        await sleep(300)
        await api.tick(1)
      },
      tap: async (rid: string) => {
        const r = await api.rect(rid)
        if (!r)
          throw new Error(
            'no HUD rect ' +
              rid +
              ' ' +
              JSON.stringify(await api.state()) +
              ((await api.ev('__cw.UI.hud.map((r) => r.id).join()')) as string),
          )
        await api.tapAt(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2))
      },
      shot: async (name: string) => {
        await api.tick(1)
        for (let i = 0; i < 20 && !(await api.state()).blink; i++) await sleep(50)
        await api.tick(1)
        const r = await send('Page.captureScreenshot', { format: 'png' })
        fs.mkdirSync(SHOTS, { recursive: true })
        fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.result!.data, 'base64'))
      },
    }
    await sleep(1500)
    const out = await body(api)
    return out.concat(errs.map((e) => 'page error: ' + String(e).slice(0, 200)))
  } finally {
    await page.close()
  }
}

// Short upright windows at fractional and high pixel ratios, and with safe area insets.
const RATIOS: [string, number, number, Screen][] = [
  ['360x440 mouse 1.5', 360, 440, { mouse: true, ratio: 1.5 }],
  ['360x400 mouse 1.5', 360, 400, { mouse: true, ratio: 1.5 }],
  ['320x480 mouse 1.5', 320, 480, { mouse: true, ratio: 1.5 }],
  ['500x400 mouse 1.5', 500, 400, { mouse: true, ratio: 1.5 }],
  ['360x400 touch 1.5', 360, 400, { ratio: 1.5 }],
  ['412x400 touch 2.625', 412, 400, { ratio: 2.625 }],
  ['360x400 touch 2.5', 360, 400, { ratio: 2.5 }],
  ['360x400 touch 3 insets', 360, 400, { ratio: 3, insets: { top: 47, bottom: 34 } }],
]

const GAME = 'https://gregrickaby.github.io/cinderwatch/'
const hit = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const hasRect = async (a: Api, id: string) => !!(await a.rect(id))

// Ends the run with `cleared` waves counted toward the score.
async function defeat(a: Api, manual: boolean, cleared = 12) {
  await a.call(
    'function (manual, cleared) { __cw.UI.setManual(manual); __cw.score.cleared = cleared; __cw.G.lives = 0; __cw.tick(1 / 30, false) }',
    manual,
    cleared,
  )
  return a.ev('__cw.G.phase')
}

// Plays the real game until wave `target` is running, clearing each wave at once with full lives.
async function playTo(a: Api, target: number) {
  const at = await a.call(
    `function (target) {
    const G = __cw.G
    const wave = () => (G.phase === 'play' ? G.level * __cw.WPL + G.k : 0)
    for (let i = 0; i < 20000 && wave() < target; i++) {
      G.lives = G.maxLives
      G.mons.length = 0
      G.queue.length = 0
      if (!G.spawning && G.nextIn > 0) G.nextIn = 0
      __cw.step(0.1)
    }
    return wave()
  }`,
    target,
  )
  if (at !== target) throw new Error('wanted wave ' + target + ', got ' + String(at))
}

// Records every banner from here on and returns the ones the recorder saw for its own test banner.
async function recordBanners(a: Api, manual: boolean) {
  return (await a.call(
    `function (manual) {
    window.__banners = []
    const U = __cw.UI
    let msg = U.msg
    Object.defineProperty(U, 'msg', {
      configurable: true,
      enumerable: true,
      get: () => msg,
      set: (v) => { msg = v; if (v !== null) window.__banners.push(v.text) },
    })
    const before = msg
    U.banner('control', 1, false)
    const control = window.__banners.slice()
    U.msg = before
    window.__banners = []
    U.setManual(manual)
    return control
  }`,
    manual,
  )) as string[]
}

async function toBoard(a: Api, want: string) {
  if ((await defeat(a, true)) !== 'defeat') throw new Error('defeat did not start')
  await a.tick(100)
  const s = await a.state()
  if (s.mode !== want) throw new Error('expected mode ' + want + ', got ' + s.mode)
}

async function setLetters(a: Api, letters: string) {
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < letters.charCodeAt(i) - 65; k++) await a.key('ArrowUp')
    if (i < 2) await a.key('ArrowRight')
  }
}

const fresh = async (a: Api, c: ShareCfg) => {
  await a.cfg(c)
  await a.ev('window.__shares.length = 0')
}

const readLayout = async (a: Api) =>
  (await a.ev(`(() => ({
    W: __cw.R.dw, H: __cw.R.dh, dpr: __cw.R.dpr || 1, touch: __cw.UI.touch, safe: __cw.R.safe,
    rects: __cw.UI.hud.filter((q) => q.id !== 'lb-backdrop').map((q) => ({ id: q.id, x: q.x, y: q.y, w: q.w, h: q.h })),
  }))()`)) as Layout

// Every hit rect is on screen, at least 44 CSS px each way on touch, and overlaps no other.
function rectFails(r: Layout, tag: string) {
  const f: string[] = []
  for (const q of r.rects) {
    const [, top, , bottom] = r.safe
    if (q.x < 0 || q.y < top || q.x + q.w > r.W || q.y + q.h > r.H - bottom)
      f.push(q.id + ' is off screen (' + tag + ')')
    if (r.touch && (q.w < 44 * r.dpr - 1 || q.h < 44 * r.dpr - 1))
      f.push(q.id + ' is under 44 CSS px (' + tag + ')')
  }
  for (let i = 0; i < r.rects.length; i++)
    for (let j = i + 1; j < r.rects.length; j++)
      if (hit(r.rects[i]!, r.rects[j]!))
        f.push(r.rects[i]!.id + ' overlaps ' + r.rects[j]!.id + ' (' + tag + ')')
  return f
}

// The red text (share note or error) is drawn whole, at least 14 CSS px tall, clear of the picker's three buttons.
async function noteDrawn(a: Api, tag: string, what = 'the share note') {
  const m = await colorBox(a.ev, [229, 85, 60])
  if (!m) return [what + ' was not drawn (' + tag + ')']
  const f = m.inside ? [] : [what + ' reaches the edge of the screen (' + tag + ')']
  if (m.h < 14 * a.dpr) f.push(what + ' is ' + m.h + ' px tall (' + tag + ')')
  for (const id of ['lb-save', 'lb-skip', 'lb-play']) {
    const r = await a.rect(id)
    if (!r) f.push(id + ' missing (' + tag + ')')
    else if (hit(m, r)) f.push(what + ' runs under ' + id + ' (' + tag + ')')
  }
  return f
}

// The share picker's letters and buttons are all there and pass the layout rules.
async function pickerLayout(a: Api, tag: string) {
  const f: string[] = []
  const r = await readLayout(a)
  const ids = r.rects.map((q) => q.id)
  if (r.touch !== a.touch) f.push('U.touch was ' + r.touch + ' (' + tag + ')')
  const letters = ['up', 'down', 'letter'].flatMap((n) => [0, 1, 2].map((i) => 'lb-' + n + i))
  for (const id of [...letters, 'lb-save', 'lb-skip', 'lb-play'])
    if (!ids.includes(id)) f.push(id + ' missing (' + tag + ')')
  f.push(...rectFails(r, tag))
  return f
}

// From the board: a copy that fails, then SHARE SCORE, so the picker opens with the note up.
async function openPickerWithNote(a: Api) {
  await toBoard(a, 'board')
  await fresh(a, { share: 'none', copy: 'fail' })
  // The copy note expires by performance.now, so the clock stands still until it has been read.
  await a.ev('void (performance.now = ((t) => () => t)(performance.now()))')
  await a.tap('lb-invite')
  await a.tap('lb-share')
}

// Short upright window: the picker with the copy note, without it, then with a blocked name.
// No taps on the picker's buttons, so a covered button can't end the run early.
async function uprightPickerCase(a: Api, size: string, tag: string) {
  await openPickerWithNote(a)
  if ((await a.state()).mode !== 'share') return ['SHARE SCORE did not open the picker']
  const f = await noteDrawn(a, tag)
  await a.shot('picker-note-' + size)
  await a.ev('delete performance.now')
  for (let i = 0; i < 40 && (await a.state()).shareMsg; i++) await sleep(100)
  await a.tick(1)
  if (await colorBox(a.ev, [229, 85, 60]))
    f.push('the message color was on screen before the message (' + tag + ')')
  f.push(...(await pickerLayout(a, tag)))
  await a.shot('picker-' + size)
  await setLetters(a, 'KKK')
  await a.key('Enter')
  const s = await a.state()
  if (s.msg !== 'That name is not allowed.')
    f.push('blocked name message was: ' + s.msg + ' (' + tag + ')')
  f.push(...(await noteDrawn(a, tag, 'the message')))
  f.push(...(await pickerLayout(a, tag + ' with a message')))
  await a.shot('picker-msg-' + size)
  return f
}

async function layoutCase(a: Api, tag: string) {
  const f: string[] = []
  await toBoard(a, 'board')
  const r = await readLayout(a)
  const ids = r.rects.map((q) => q.id)
  for (const id of ['lb-share', 'lb-invite', 'lb-play'])
    if (!ids.includes(id)) f.push(id + ' missing (' + tag + ')')
  f.push(...rectFails(r, tag))
  const sh = r.rects.find((q) => q.id === 'lb-share'),
    iv = r.rects.find((q) => q.id === 'lb-invite')
  if (sh && iv && (sh.w !== iv.w || sh.h !== iv.h || sh.y !== iv.y))
    f.push('share buttons differ in size (' + tag + ')')
  await a.shot('share-' + tag)
  return f
}

async function bannerCase(
  hash: string,
  w: number,
  h: number,
  want: string[],
  wave: number,
  manual: boolean,
) {
  return run(hash, w, h, async (a) => {
    const f: string[] = []
    const control = await recordBanners(a, manual)
    if (!control.includes('control')) f.push('banner recorder did not fire')
    if (wave) {
      const level = Math.floor((wave - 1) / 7),
        k = ((wave - 1) % 7) + 1
      await a.call(
        `function (level, k, cleared) {
        const G = __cw.G
        G.level = level; G.k = k; G.phase = 'play'; G.spawning = false
        G.bossWave = false; G.queue = []; G.mons.length = 0; G.nextIn = 0
        __cw.score.cleared = cleared
      }`,
        level,
        k - 1,
        wave,
      )
    }
    await a.tick(20, 0.5)
    const seen = ((await a.ev('window.__banners')) as string[]).filter(
      (t) => !/^Wave |^The /.test(t) && !/battlefield/i.test(t),
    )
    if (JSON.stringify(seen.sort()) !== JSON.stringify(want.slice().sort()))
      f.push('banners ' + JSON.stringify(seen) + ', wanted ' + JSON.stringify(want))
    return f
  })
}

;(async () => {
  srv = await servePage()
  const fails: string[] = []
  const add = (tag: string, list: string[]) => list.forEach((f) => fails.push(f + ' (' + tag + ')'))

  // Layout matrix: a full 10-row board, nothing overlaps, touch targets are 44 CSS px.
  for (const [tag, w, h, hash] of [
    ['1440x900', 1440, 900, 'desk=1&k=1&full=1'],
    ['1024x640', 1024, 640, 'desk=1&k=1&full=1'],
    ['390x844', 390, 844, 'desk=0&k=1&full=1'],
    ['360x640', 360, 640, 'desk=0&k=1&full=1'],
    ['844x390', 844, 390, 'desk=0&k=1&full=1'],
  ] as [string, number, number, string][])
    add(tag, await run(hash, w, h, (a) => layoutCase(a, tag)))

  // Phone held sideways: the share picker's layout, then SHARE and CANCEL.
  for (const [w, h] of [
    [844, 390],
    [667, 375],
    [780, 280],
    [460, 360],
  ] as [number, number][]) {
    const tag = 'picker ' + w + 'x' + h
    add(
      tag,
      await run('desk=0&k=1&full=1', w, h, async (a) => {
        const f: string[] = []
        // A copy that just failed is still announced in the picker.
        await openPickerWithNote(a)
        f.push(...(await noteDrawn(a, tag)))
        await a.ev('delete performance.now')
        await a.tap('lb-skip')
        await fresh(a, { share: 'ok', copy: 'ok' })
        await a.tap('lb-share')
        if ((await a.state()).mode !== 'share') return ['SHARE SCORE did not open the picker']
        f.push(...(await pickerLayout(a, tag)))
        await a.shot('share-picker-' + w + 'x' + h)

        await a.tap('lb-skip')
        let s = await a.state()
        if (s.mode !== 'board' || s.saved || (await a.shares()).length)
          f.push('CANCEL gave ' + JSON.stringify([s.mode, s.saved, (await a.shares()).length]))
        if ((await a.ev('__cw.G.phase')) !== 'defeat') return f.concat('CANCEL played again')

        await a.tap('lb-share')
        if ((await a.state()).mode !== 'share') return f.concat('the picker did not reopen')
        await a.tap('lb-save')
        s = await a.state()
        const sh = await a.shares()
        if (s.mode !== 'board' || s.saved !== 'AAA' || sh.length !== 1)
          f.push('SHARE gave ' + JSON.stringify([s.mode, s.saved, sh.length]))
        else if (!sh[0]!.url.includes('#vs=AAA-') || !sh[0]!.active || !sh[0]!.sync)
          f.push('SHARE shared ' + JSON.stringify(sh[0]))
        if ((await a.ev('__cw.G.phase')) !== 'defeat') f.push('SHARE played again')
        if ((await a.ev('__posts.length')) !== 0) f.push('the share picker posted a score')
        return f
      }),
    )
  }

  // Short upright windows, several cases at once.
  const upright: Case[] = []
  for (const [w, h] of [
    [320, 480],
    [360, 480],
    [390, 480],
    [599, 480],
    [360, 500],
    [390, 500],
    [360, 519],
    [360, 520],
    [360, 440],
    [360, 420],
    [360, 400],
    [500, 400],
  ] as [number, number][]) {
    const tag = 'upright picker ' + w + 'x' + h
    upright.push([
      tag,
      () => run('desk=0&k=1&full=1', w, h, (a) => uprightPickerCase(a, w + 'x' + h, tag)),
    ])
  }

  // Mouse window: only the three buttons, on screen and apart.
  const mouseTag = 'upright picker 360x480 mouse'
  upright.push([
    mouseTag,
    () =>
      run(
        'desk=1&k=1&full=1',
        360,
        480,
        async (a) => {
          await toBoard(a, 'board')
          await fresh(a, { share: 'ok', copy: 'ok' })
          await a.tap('lb-share')
          if ((await a.state()).mode !== 'share') return ['SHARE SCORE did not open the picker']
          const r = await readLayout(a)
          const three = ['lb-save', 'lb-skip', 'lb-play']
          const rects = r.rects.filter((q) => three.includes(q.id))
          const missing = three.filter((id) => !rects.some((q) => q.id === id))
          await a.shot('picker-mouse-360x480')
          return missing.map((id) => id + ' missing').concat(rectFails({ ...r, rects }, mouseTag))
        },
        { mouse: true },
      ),
  ])

  for (const [name, w, h, screen] of RATIOS) {
    const tag = 'upright picker ' + name
    upright.push([
      tag,
      () =>
        run(
          'desk=1&k=1&full=1',
          w,
          h,
          (a) => uprightPickerCase(a, name.replaceAll(' ', '-'), tag),
          screen,
        ),
    ])
  }

  for (const [tag, list] of await inParallel(upright)) add(tag, list)

  // Missed the top 10: the picker opens, shares with the picked initials, never posts, then the second press skips the picker.
  add(
    'missed top 10',
    await run('desk=1&k=1&full=1', 1487, 812, async (a) => {
      const f: string[] = []
      await toBoard(a, 'board')
      let s = await a.state()
      if (!s.shareButtons) f.push('no share buttons after a player defeat')
      for (const id of ['lb-share', 'lb-invite', 'lb-play'])
        if (!(await hasRect(a, id))) f.push(id + ' rect missing')
      await fresh(a, { share: 'ok', copy: 'ok' })
      await a.tap('lb-share')
      s = await a.state()
      if (s.mode !== 'share') return f.concat('SHARE SCORE did not open the picker, mode ' + s.mode)
      if ((await a.shares()).length) f.push('shared before the initials were confirmed')
      if (await hasRect(a, 'lb-invite')) f.push('INVITE showed in the picker')
      await a.shot('share-picker-1487')
      await setLetters(a, 'KKK')
      await a.key('Enter')
      s = await a.state()
      if (s.msg !== 'That name is not allowed.') f.push('blocked name message was: ' + s.msg)
      if (s.mode !== 'share') f.push('picker closed on a blocked name')
      if ((await a.shares()).length) f.push('a blocked name was shared')
      await a.key('Escape')
      s = await a.state()
      if (s.mode !== 'board') f.push('Escape did not return to the board')
      if ((await a.shares()).length) f.push('Escape shared')
      if (s.saved) f.push('Escape remembered initials')
      await a.tap('lb-share')
      await a.tap('lb-skip')
      if ((await a.state()).mode !== 'board') f.push('CANCEL did not return to the board')
      await a.tap('lb-share')
      await a.key('ArrowUp')
      await a.tap('lb-save')
      s = await a.state()
      const sh = await a.shares()
      if (s.mode !== 'board') f.push('SHARE did not return to the board, mode ' + s.mode)
      if (sh.length !== 1) return f.concat('SHARE made ' + sh.length + ' shares')
      const m = /^https:\/\/gregrickaby\.github\.io\/cinderwatch\/#vs=BAA-(\d+)$/.exec(sh[0]!.url)
      if (!m || +m[1]! < 1) f.push('shared url was ' + sh[0]!.url)
      if (sh[0]!.via !== 'share') f.push('shared through ' + sh[0]!.via)
      if (!sh[0]!.active || !sh[0]!.sync)
        f.push('no user activation inside navigator.share, or the call was deferred')
      if (!/^I cleared 12 waves in Cinderwatch\. Beat it\.$/.test(sh[0]!.text))
        f.push('share text was ' + sh[0]!.text)
      if (s.saved !== 'BAA') f.push('initials not remembered: ' + s.saved)
      if ((await a.ev('__posts.length')) !== 0) f.push('the share picker posted a score')
      if (s.rows && s.rows.some((r) => r.name === 'BAA')) f.push('the share picker added a row')
      await a.tap('lb-share')
      s = await a.state()
      if (s.mode !== 'board') f.push('second SHARE SCORE reopened the picker')
      if ((await a.shares()).length !== 2) f.push('second SHARE SCORE did not share at once')
      await a.tap('lb-invite')
      const sh2 = await a.shares()
      if (sh2.length !== 3 || sh2[2]!.url !== GAME)
        f.push('INVITE shared ' + JSON.stringify(sh2[2]))
      else if (!sh2[2]!.active || !sh2[2]!.sync)
        f.push('INVITE call was deferred or had no user activation')
      if ((await a.ev('__posts.length')) !== 0) f.push('a share posted a score')
      await a.key('Enter')
      await a.tick(2)
      if ((await a.ev('__cw.G.phase')) !== 'crumble') f.push('Enter did not play again')
      return f
    }),
  )

  // A saved score shares at once with the saved initials; the entry step has no share buttons.
  add(
    'saved score',
    await run('desk=1&k=1', 1487, 812, async (a) => {
      const f: string[] = []
      await toBoard(a, 'entry')
      const s0 = await a.state()
      if (s0.shareButtons || (await hasRect(a, 'lb-share')) || (await hasRect(a, 'lb-invite')))
        f.push('share buttons showed during the initials entry')
      await setLetters(a, 'AAB')
      await a.tap('lb-save')
      await sleep(300)
      await a.tick(1)
      const s = await a.state()
      if (s.mode !== 'board' || s.saved !== 'AAB')
        return f.concat('save gave ' + s.mode + ' ' + s.saved)
      await fresh(a, { share: 'ok', copy: 'ok' })
      await a.tap('lb-share')
      const sh = await a.shares()
      if ((await a.state()).mode !== 'board') f.push('SHARE SCORE opened the picker after a save')
      if (
        sh.length !== 1 ||
        !/^https:\/\/gregrickaby\.github\.io\/cinderwatch\/#vs=AAB-\d+$/.test(sh[0]!.url)
      )
        f.push('shared ' + JSON.stringify(sh))
      else if (!sh[0]!.active || !sh[0]!.sync)
        f.push('no user activation inside navigator.share, or the call was deferred')
      await a.shot('share-saved-1487')
      return f
    }),
  )

  // Touch input reaches the share button with user activation.
  add(
    'touch',
    await run('desk=0&k=1&full=1', 390, 844, async (a) => {
      const f: string[] = []
      await toBoard(a, 'board')
      await fresh(a, { share: 'ok', copy: 'ok' })
      await a.tap('lb-invite')
      const sh = await a.shares()
      if (sh.length !== 1 || sh[0]!.url !== GAME || !sh[0]!.active || !sh[0]!.sync)
        f.push('touch INVITE shared ' + JSON.stringify(sh))
      return f
    }),
  )

  // Fallbacks and messages.
  add(
    'fallbacks',
    await run('desk=1&k=1&full=1', 1487, 812, async (a) => {
      const f: string[] = []
      await toBoard(a, 'board')
      const INV = 'Play Cinderwatch with me. ' + GAME
      await fresh(a, { share: 'none', copy: 'ok' })
      await a.tap('lb-invite')
      let sh = await a.shares(),
        s = await a.state()
      if (sh.length !== 1 || sh[0]!.via !== 'clip' || sh[0]!.text !== INV)
        f.push('copy fallback shared ' + JSON.stringify(sh))
      if (s.shareMsg !== 'LINK COPIED')
        f.push('message was "' + s.shareMsg + '", wanted LINK COPIED')
      await a.shot('share-copied-1487')
      await sleep(2800)
      if ((await a.state()).shareMsg !== '') f.push('LINK COPIED did not clear after 2.5 s')

      await fresh(a, { share: 'none', copy: 'fail' })
      await a.tap('lb-invite')
      s = await a.state()
      if (s.shareMsg !== 'COULD NOT COPY THE LINK')
        f.push('failed copy message was "' + s.shareMsg + '"')
      await a.shot('share-failed-1487')
      await sleep(2800)

      await fresh(a, { share: 'none', copy: 'none' })
      await a.tap('lb-invite')
      s = await a.state()
      if (s.shareMsg !== 'COULD NOT COPY THE LINK')
        f.push('missing clipboard message was "' + s.shareMsg + '"')
      await sleep(2800)

      await fresh(a, { share: 'abort', copy: 'ok' })
      await a.tap('lb-invite')
      sh = await a.shares()
      s = await a.state()
      if (sh.length !== 1 || sh[0]!.via !== 'share')
        f.push('AbortError path shared ' + JSON.stringify(sh))
      if (s.shareMsg) f.push('AbortError showed "' + s.shareMsg + '"')

      await fresh(a, { share: 'fail', copy: 'ok' })
      await a.tap('lb-invite')
      sh = await a.shares()
      s = await a.state()
      if (sh.length !== 2 || sh[1]!.via !== 'clip')
        f.push('rejected share did not copy ' + JSON.stringify(sh))
      if (s.shareMsg !== 'LINK COPIED') f.push('rejected share message was "' + s.shareMsg + '"')
      await sleep(2800)

      await fresh(a, { share: 'ok', copy: 'ok', native: true })
      await a.tap('lb-invite')
      sh = await a.shares()
      if (
        sh.length !== 1 ||
        sh[0]!.via !== 'native' ||
        sh[0]!.payload !== INV ||
        sh[0]!.type !== 'string'
      )
        f.push('cinderShare got ' + JSON.stringify(sh))
      if ((await a.state()).shareMsg) f.push('native share showed a message')

      await fresh(a, { share: 'hang', copy: 'ok' })
      await a.tap('lb-invite')
      await a.tap('lb-invite')
      await a.tap('lb-share')
      sh = await a.shares()
      s = await a.state()
      if (sh.length !== 1) f.push('a press during a pending share made ' + sh.length + ' shares')
      if (!s.shareBusy) f.push('shareBusy was not set while the share was pending')
      if (s.mode !== 'board') f.push('SHARE SCORE opened the picker during a pending share')
      return f
    }),
  )

  // No buttons after an AI defeat or on a board opened from the title.
  const S: [string, string, number] = ['s', 'KeyS', 83],
    I: [string, string, number] = ['i', 'KeyI', 73]
  add(
    'keys',
    await run('desk=1&k=1&full=1', 1487, 812, async (a) => {
      const f: string[] = []
      await toBoard(a, 'board')
      await fresh(a, { share: 'ok', copy: 'ok' })
      await a.press(...S, 4)
      await a.press(...S, 2)
      await a.press(...S, 1)
      await a.press(...S, 0, true)
      await a.press(...I, 0, true)
      if ((await a.state()).mode !== 'board' || (await a.shares()).length)
        f.push('S or I acted on a repeat or a modifier combination')
      await a.press(...I)
      let sh = await a.shares()
      if (sh.length !== 1 || sh[0]!.url !== GAME || !sh[0]!.active || !sh[0]!.sync)
        f.push('I shared ' + JSON.stringify(sh))
      await a.press(...S)
      if ((await a.state()).mode !== 'share') f.push('S did not open the picker')
      await a.key('Enter')
      sh = await a.shares()
      if (sh.length !== 2 || !/#vs=AAA-\d+$/.test(sh[1]!.url) || !sh[1]!.sync)
        f.push('S then Enter shared ' + JSON.stringify(sh[1]))
      await a.press(...S)
      if ((await a.shares()).length !== 3) f.push('S did not share at once with saved initials')
      return f
    }),
  )
  add(
    'keys after ai defeat',
    await run('desk=1&k=1&ai=1', 1487, 812, async (a) => {
      const f: string[] = []
      await defeat(a, false)
      await fresh(a, { share: 'ok', copy: 'ok' })
      await a.tick(60)
      await a.press(...S)
      await a.press(...I)
      if ((await a.shares()).length || (await a.state()).mode === 'share')
        f.push('S or I acted after an AI defeat')
      return f
    }),
  )
  add(
    'save then play again',
    await run('desk=1&k=1', 1487, 812, async (a) => {
      const f: string[] = []
      await toBoard(a, 'entry')
      await a.ev('window.__holdPost = true')
      await setLetters(a, 'AAB')
      await a.tap('lb-save')
      if (!(await a.state()).sending) return ['the save was not pending']
      const r = await a.rect('lb-play')
      if (!r) return ['PLAY AGAIN was missing']
      const px = Math.round((r.x + r.w / 2) / a.dpr),
        py = Math.round((r.y + r.h / 2) / a.dpr)
      await a.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py })
      for (const type of ['mousePressed', 'mouseReleased'])
        await a.send('Input.dispatchMouseEvent', {
          type,
          x: px,
          y: py,
          button: 'left',
          clickCount: 1,
        })
      await a.ev('window.__holdPost = false; window.__release()')
      await sleep(300)
      if ((await a.state()).mode !== 'none')
        f.push('a late save set the mode before the next frame')
      await a.tick(2)
      const s = await a.state()
      if (s.mode !== 'none' || s.over || s.sending)
        f.push(
          'a late save opened the modal over the game: ' +
            JSON.stringify([s.mode, s.over, s.sending]),
        )
      if (await a.ev('__cw.UI.hud.some((r) => r.id.startsWith("lb-"))'))
        f.push('modal rects remain')
      const before = await a.ev('__cw.UI.keys.size')
      await a.ev(
        'window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowLeft", key: "ArrowLeft" }))',
      )
      if ((await a.ev('__cw.UI.keys.has("ArrowLeft")')) !== true || before !== 0)
        f.push('game input did not work after Play again')
      await a.tick(400)
      await a.ev(
        '(() => { const G = __cw.G; G.level = 1; G.k = 3; __cw.score.cleared = 10; G.lives = 0; __cw.tick(1 / 30, false) })()',
      )
      await a.tick(100)
      const again = await a.state()
      if (!again.over) return f.concat('the second game over did not open, mode ' + again.mode)
      if (!again.rows || !again.rows.some((r) => r.name === 'AAB'))
        f.push('the saved score is missing from the board after Play again')
      return f
    }),
  )
  for (const fail of [false, true])
    add(
      fail ? 'late failed save in the picker' : 'late save in the picker',
      await run('desk=1&k=1', 1487, 812, async (a) => {
        const f: string[] = []
        await toBoard(a, 'entry')
        await a.ev('window.__holdPost = true')
        if (fail) await a.ev('window.__failPost = true')
        await setLetters(a, 'AAB')
        await a.tap('lb-save')
        if (!(await a.state()).sending) return ['the save was not pending']
        await a.tap('lb-skip')
        await fresh(a, { share: 'ok', copy: 'ok' })
        await a.tap('lb-share')
        if ((await a.state()).mode !== 'share') return ['SHARE SCORE did not open the picker']
        await a.key('ArrowUp')
        const before = (await a.state()).name
        await a.ev('window.__holdPost = false; window.__release()')
        await sleep(300)
        await a.tick(2)
        const s = await a.state()
        if (s.mode !== 'share') f.push('a late save changed the picker, mode ' + s.mode)
        if (s.msg) f.push('a late save wrote into the picker: ' + s.msg)
        if (s.name !== before) f.push('picker letters changed from ' + before + ' to ' + s.name)
        if (s.sending) f.push('sending stayed set')
        await a.key('Enter')
        const sh = await a.shares()
        if (sh.length !== 1 || !sh[0]!.url.includes('#vs=' + before + '-'))
          f.push('the picker shared ' + JSON.stringify(sh.map((x) => x.url)) + ', wanted ' + before)
        return f
      }),
    )
  add(
    'late save',
    await run('desk=1&k=1', 1487, 812, async (a) => {
      const f: string[] = []
      await toBoard(a, 'entry')
      await a.ev('window.__holdPost = true')
      await setLetters(a, 'AAB')
      await a.tap('lb-save')
      if (!(await a.state()).sending) return ['the save was not pending']
      await a.tap('lb-play')
      await a.tick(400)
      await a.ev(
        `(() => { const G = __cw.G; G.level = 1; G.k = 3; __cw.score.cleared = 10; G.lives = 0; __cw.tick(1 / 30, false) })()`,
      )
      await a.tick(100)
      let s = await a.state()
      if (s.mode !== 'entry')
        return f.concat('second defeat did not open the entry, mode ' + s.mode)
      await a.ev('window.__holdPost = false; window.__release()')
      await sleep(300)
      await a.tick(1)
      s = await a.state()
      if (s.mode !== 'entry' || s.saved || s.sending)
        f.push('a late save changed the new run: ' + JSON.stringify([s.mode, s.saved, s.sending]))
      await a.tap('lb-skip')
      await fresh(a, { share: 'ok', copy: 'ok' })
      await a.tap('lb-share')
      if ((await a.state()).mode !== 'share') return f.concat('SHARE SCORE did not open the picker')
      await a.key('Enter')
      const sh = await a.shares()
      if (sh.length !== 1 || !sh[0]!.url.endsWith('#vs=AAA-10'))
        f.push('shared ' + JSON.stringify(sh.map((x) => x.url)) + ', wanted wave 10 for AAA')
      return f
    }),
  )
  add(
    'ai defeat',
    await run('desk=1&k=1&ai=1', 1487, 812, async (a) => {
      const f: string[] = []
      await defeat(a, false)
      for (let i = 0; i < 20; i++) {
        await a.tick(7)
        const s = await a.state()
        if (s.shareButtons || (await hasRect(a, 'lb-share')) || (await hasRect(a, 'lb-invite')))
          f.push('share buttons showed after an AI defeat')
      }
      return f
    }),
  )
  add(
    'title board',
    await run('desk=1&k=1', 1487, 812, async (a) => {
      const f: string[] = []
      await a.tick(2)
      await a.tap('lb')
      const s = await a.state()
      if (s.mode !== 'board') return ['the button did not open the board']
      if (s.shareButtons || (await hasRect(a, 'lb-share')) || (await hasRect(a, 'lb-invite')))
        f.push('share buttons showed on the title board')
      return f
    }),
  )

  add(
    'boss banner before the win',
    await run('desk=1&k=1&vs=ZQX-13', 1487, 812, async (a) => {
      const f: string[] = []
      await a.call('function () { __cw.UI.setManual(true) }')
      await a.call(
        `function () {
        const G = __cw.G
        G.level = 1; G.k = 6; G.phase = 'play'; G.spawning = false
        G.bossWave = false; G.queue = []; G.mons.length = 0; G.nextIn = 0
        __cw.score.cleared = 14
      }`,
      )
      const seen = (await a.call(
        `function () {
        const out = []
        for (let i = 0; i < 80; i++) {
          __cw.tick(0.1, false)
          const m = __cw.UI.msg && __cw.UI.msg.text
          if (m && out[out.length - 1] !== m) out.push(m)
        }
        return out
      }`,
      )) as string[]
      const boss = seen.findIndex((t) => t.startsWith('Wave 7/7 · ')),
        win = seen.indexOf('You beat ZQX! Past 13 waves.')
      if (boss < 0) f.push('the boss banner was never shown: ' + JSON.stringify(seen))
      else if (win < 0) f.push('the win banner was never shown: ' + JSON.stringify(seen))
      else if (boss > win) f.push('the win banner came before the boss banner')
      return f
    }),
  )
  add(
    'no win banner over a defeat',
    await run('desk=1&k=1&vs=ZQX-13', 1487, 812, async (a) => {
      const f: string[] = []
      await a.call('function () { __cw.UI.setManual(true) }')
      await a.call(
        `function () {
        const G = __cw.G
        G.level = 1; G.k = 6; G.phase = 'play'; G.spawning = false
        G.bossWave = false; G.queue = []; G.mons.length = 0; G.nextIn = 0
        __cw.score.cleared = 14
      }`,
      )
      await a.call('function () { __cw.tick(0.1, false); __cw.G.lives = 0; __cw.tick(0.1, false) }')
      const seen = (await a.call(
        `function () {
        const out = []
        for (let i = 0; i < 80; i++) {
          __cw.tick(0.1, false)
          const m = __cw.UI.msg && __cw.UI.msg.text
          if (m && out[out.length - 1] !== m) out.push(m)
        }
        return out
      }`,
      )) as string[]
      if (seen.some((t) => t.startsWith('You beat'))) f.push('the win banner showed after defeat')
      return f
    }),
  )

  add(
    'challenge beaten by playing',
    await run('desk=1&vs=ABC-12', 1487, 812, async (a) => {
      const f: string[] = []
      if (!(await recordBanners(a, true)).includes('control'))
        f.push('banner recorder did not fire')
      const beaten = async () =>
        ((await a.ev('window.__banners')) as string[]).filter((t) => t.startsWith('You beat'))
      await playTo(a, 13)
      await a.tick(12, 0.5)
      if ((await beaten()).length) f.push('the win banner showed at 12 cleared waves')
      await playTo(a, 14)
      await a.tick(12, 0.5)
      const seen = await beaten()
      if (seen.join() !== 'You beat ABC! Past 12 waves.')
        f.push('at 13 cleared waves the banners were ' + JSON.stringify(seen))
      const all = (await a.ev('window.__banners')) as string[]
      if (!all.includes('ABC cleared 12 waves. Beat it.'))
        f.push('the challenge banner was never shown')
      return f
    }),
  )

  // Challenge links.
  add(
    'challenge',
    await bannerCase(
      'desk=1&k=1&vs=ZQX-12',
      1487,
      812,
      ['ZQX cleared 12 waves. Beat it.'],
      0,
      true,
    ),
  )
  add(
    'beaten',
    await bannerCase(
      'desk=1&k=1&vs=ZQX-12',
      1487,
      812,
      ['ZQX cleared 12 waves. Beat it.', 'You beat ZQX! Past 12 waves.'],
      13,
      true,
    ),
  )
  add(
    'not beaten at 12',
    await bannerCase(
      'desk=1&k=1&vs=ZQX-12',
      1487,
      812,
      ['ZQX cleared 12 waves. Beat it.'],
      12,
      true,
    ),
  )
  add(
    'ai at 13',
    await bannerCase(
      'desk=1&k=1&vs=ZQX-12&ai=1',
      1487,
      812,
      ['ZQX cleared 12 waves. Beat it.'],
      13,
      false,
    ),
  )
  for (const bad of [
    '',
    'ZQ-12',
    'Z1X-12',
    'ZQX-0',
    'ZQX--1',
    'ZQX-1.5',
    'ZQX-501',
    'ZQX-12-5',
    '<b>-12',
    'KKK-12',
  ])
    add(
      'bad hash ' + (bad || 'none'),
      await bannerCase(
        'desk=1&k=1' + (bad ? '&vs=' + encodeURIComponent(bad) : ''),
        1487,
        812,
        [],
        0,
        true,
      ),
    )

  console.log('%s', fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL %s', e instanceof Error ? e.message : String(e))
    await srv?.close()
    process.exit(1)
  })
