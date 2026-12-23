// Next wave preview check: between waves a plate under the wave plate shows the queue that then spawns, stays on screen and clear of every other plate and button, and is gone before the first wave, during a wave and after a defeat.
// A tap or click on the plate reaches no pad under it and dismisses an open menu. With 15 types the plate shows 5 faces and +10.
// An open tower menu does not move when the plate comes or goes, and still follows its pad when the camera pans or the phone turns.
// A menu opened in a gap leaves the top of the screen with its pad, keeping the offset the plate pushed it down by (0 above or clear of the plate) going up, loses it as the pad comes down, and never leaves the bottom.
// A tap on that menu where it covers the wave plate does not call the wave.
// The leaderboard fetch is stubbed in the page, so the LEADERBOARD button is there and nothing reaches the live board. Waves are reached by playing, and a wave is called with a real click or tap.
// Usage: SHOTS=<dir> node tools/check-preview.ts   (prints one line: ok, or what failed; SHOTS saves a screenshot per viewport, and one of a boss next)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import fs from 'node:fs'
import path from 'node:path'
import { launchChrome } from './chrome.ts'
import { servePage, type Served } from './serve.ts'

const SHOTS = process.env.SHOTS
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface View {
  name: string
  w: number
  h: number
  dpr: number
  touch: boolean
  safe?: { top: number; left: number; bottom: number; right: number }
}
const VIEWS: View[] = [
  { name: 'desktop', w: 1440, h: 900, dpr: 1, touch: false },
  { name: 'phone', w: 360, h: 640, dpr: 3, touch: true },
  {
    name: 'sideways',
    w: 740,
    h: 360,
    dpr: 3,
    touch: true,
    safe: { top: 0, left: 44, bottom: 21, right: 44 },
  },
]

interface Rect {
  id: string
  x: number
  y: number
  w: number
  h: number
}
interface Entry {
  t: number
  type: string
  hpMul?: number
}
interface Look {
  phase: string
  spawning: boolean
  k: number
  next: Entry[] | null
  bosses: string[]
  plates: Rect[]
  hud: Rect[]
  icons: string[]
  texts: { str: string; x: number; y: number }[]
  safe: number[]
  W: number
  H: number
  hudTop: number
  dpr: number
}

// Draws one frame and reads back what the HUD drew.
const LOOK = `(() => { const c = __cw, G = c.G, UI = c.UI, icons = [], texts = []
  c.REC.on = { icon: (name) => icons.push(name), text: (str, x, y) => texts.push({ str: String(str), x, y }) }
  c.tick(1 / 30, true); c.REC.on = null
  const rect = (r) => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h })
  return { phase: G.phase, spawning: G.spawning, k: G.k, next: G.next, bosses: Object.keys(c.MON).filter((t) => c.MON[t].boss),
    plates: UI.plates.map(rect), hud: UI.hud.map(rect), icons: icons.filter((n) => n in c.MON), texts,
    safe: c.R.safe, W: c.R.dw, H: c.R.dh, hudTop: c.R.hudTop, dpr: c.R.dpr || 1 } })()`
const until = (cond: string) =>
  `(() => { const G = __cw.G; for (let i = 0; i < 6000 && !(${cond}); i++) { G.lives = G.maxLives; __cw.step(1 / 30) } return !!(${cond}) })()`
const GAP = `G.phase === 'play' && !G.spawning && G.next && G.nextIn > 1`
const STUB = `(() => { const real = window.fetch.bind(window)
  window.fetch = async (u, o) => String(u).endsWith('/scores') ? new Response(JSON.stringify({ scores: [{ name: 'ASH', wave: 12 }] })) : real(u, o) })()`
// 15 types with a boss among them, counts 1 to 15.
const MANY = `(() => { const c = __cw, types = ['giant', ...Object.keys(c.MON).filter((t) => !c.MON[t].boss).slice(0, 14)]
  c.G.next = types.flatMap((type, i) => Array.from({ length: i + 1 }, () => ({ t: 1, type }))) })()`

let srv: Served | undefined
const fails: string[] = []

interface Api {
  ev: <T>(e: string) => Promise<T>
  press: (r: Rect, dpr: number) => Promise<void>
  shot: (name: string) => Promise<void>
  resize: (w: number, h: number) => Promise<void>
}

async function onPage(view: View, body: (api: Api) => Promise<void>) {
  const page = await launchChrome({
    flags: GL.concat([
      '--window-size=' + view.w + ',' + view.h,
      '--force-device-scale-factor=' + view.dpr,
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
    await send('Emulation.setDeviceMetricsOverride', {
      width: view.w,
      height: view.h,
      deviceScaleFactor: view.dpr,
      mobile: view.touch,
    })
    if (view.touch) {
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      await send('Emulation.setEmitTouchEventsForMouse', { enabled: false })
    }
    if (view.safe) await send('Emulation.setSafeAreaInsetsOverride', { insets: view.safe })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB })
    await send('Page.navigate', { url: srv!.url + '#seed=4&manual=1&noscale=1' })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch (e) {
        if (page.closed) throw e
      }
    }
    const press = async (r: Rect, dpr: number) => {
      const x = (r.x + r.w / 2) / dpr,
        y = (r.y + r.h / 2) / dpr
      if (view.touch) {
        await send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y, id: 0 }],
        })
        await sleep(60)
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
          await send('Input.dispatchMouseEvent', {
            type,
            x,
            y,
            button: type === 'mouseMoved' ? 'none' : 'left',
            clickCount: 1,
          })
    }
    const shot = async (name: string) => {
      if (!SHOTS) return
      const r = await send('Page.captureScreenshot', { format: 'png' })
      fs.mkdirSync(SHOTS, { recursive: true })
      fs.writeFileSync(
        path.join(SHOTS, name + '.png'),
        Buffer.from(r.result!.data as string, 'base64'),
      )
    }
    const resize = async (w: number, h: number) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: h,
        deviceScaleFactor: view.dpr,
        mobile: view.touch,
      })
      await sleep(500)
    }
    await body({ ev, press, shot, resize })
  } finally {
    await page.close()
  }
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The plate is there, on screen, clear of everything, and its faces and counts are those of G.next. */
function checkPlate(r: Look, tag: string) {
  const bad = (m: string) => fails.push(tag + ': ' + m)
  const p = r.plates.find((q) => q.id === 'preview')
  if (!p || !r.next) return bad('no preview plate')
  const [iL = 0, iT = 0, iR = 0, iB = 0] = r.safe
  if (p.x < iL || p.y < iT || p.x + p.w > r.W - iR || p.y + p.h > r.H - iB)
    bad('off screen ' + JSON.stringify(p) + ' of ' + r.W + 'x' + r.H + ' insets ' + r.safe.join())
  for (const q of [...r.plates, ...r.hud])
    if (q.id !== 'preview' && overlaps(p, q)) bad('overlaps ' + q.id)
  const wave = r.plates.find((q) => q.id === 'wave')!
  if (p.y < wave.y + wave.h) bad('not under the wave plate')
  const top = r.plates.filter((q) => q.id !== 'preview' && q.id !== 'title')
  if (r.hudTop > Math.max(...top.map((q) => q.y + q.h))) bad('R.hudTop includes the preview')

  const count = new Map<string, number>()
  for (const e of r.next) count.set(e.type, (count.get(e.type) ?? 0) + 1)
  const boss = (t: string) => Number(r.bosses.includes(t))
  const want = [...count].sort((a, b) => boss(b[0]) - boss(a[0]) || b[1] - a[1])
  const shown = want.slice(0, r.icons.length)
  if (!r.icons.length || r.icons.join() !== shown.map((g) => g[0]).join())
    bad('faces ' + r.icons.join() + ', want ' + want.map((g) => g[0]).join())
  const inPlate = r.texts
    .filter((t) => t.x > p.x && t.x < p.x + p.w && t.y > p.y && t.y < p.y + p.h)
    .map((t) => t.str)
  const labels = shown.map(([type, n]) => (boss(type) ? 'BOSS' : '×' + n))
  if (shown.length < want.length) labels.push('+' + (want.length - shown.length))
  if (inPlate.join() !== labels.join()) bad('reads ' + inPlate.join() + ', want ' + labels.join())
}

const noPlate = (r: Look, tag: string) => {
  if (r.plates.some((q) => q.id === 'preview')) fails.push(tag + ': preview plate drawn')
}

/** Calls the wave with a real click or tap on the wave plate, and compares what spawns with what was shown. */
async function callEarly(api: Api, tag: string) {
  const r = await api.ev<Look>(LOOK)
  const wave = r.hud.find((q) => q.id === 'wave')
  if (!wave) return void fails.push(tag + ': the wave plate cannot be tapped')
  await api.press(wave, r.dpr)
  const nextIn = await api.ev<number>('__cw.G.nextIn')
  if (nextIn > 0.4) fails.push(tag + ': the wave was not called, ' + nextIn + ' s left')
  await spawnsShown(api, r.next, tag)
}

async function spawnsShown(api: Api, shown: Entry[] | null, tag: string) {
  if (!(await api.ev<boolean>(until('G.spawning')))) return void fails.push(tag + ': no wave')
  const queue = await api.ev<Entry[]>('__cw.G.queue')
  if (JSON.stringify(queue) !== JSON.stringify(shown))
    fails.push(tag + ': spawned a queue that was not the one shown')
  noPlate(await api.ev<Look>(LOOK), tag + ' during a wave')
}

// Locks the camera so that a pad, lifted by `lift`, is drawn at canvas pixel (x, y).
const aim = (i: number, lift: string, x: number, y: number) =>
  `(() => { const c = __cw, pad = c.G.B.pads[${i}]; let lk = [pad.x, pad.z, 1.3]
  const at = (l) => { c.lock = l; c.FX.shake = 0; c.tick(1 / 30, false); return c.UI.proj(pad.x, pad.y + (${lift}), pad.z) }
  for (let n = 0; n < 6; n++) { const a = at(lk), u = at([lk[0] + 1, lk[1], lk[2]]), v = at([lk[0], lk[1] + 1, lk[2]])
    const ux = u.x - a.x, uy = u.y - a.y, vx = v.x - a.x, vy = v.y - a.y, dx = ${x} - a.x, dy = ${y} - a.y, det = ux * vy - vx * uy
    lk = [lk[0] + (dx * vy - vx * dy) / det, lk[1] + (ux * dy - dx * uy) / det, lk[2]] }
  const got = at(lk); return Math.hypot(got.x - ${x}, got.y - ${y}) })()`

/** A tap or click on the plate does nothing to the pad under it, and reaches that pad once the plate is gone. */
async function swallows(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' tap on the plate: ' + m)
  }
  await api.ev('__cw.UI.setManual(false); __cw.UI.titleT = 16; __cw.UI.closeMenu()')
  if (!(await api.ev<boolean>(until(GAP)))) return bad('no gap')
  const r = await api.ev<Look>(LOOK)
  const p = r.plates.find((q) => q.id === 'preview')
  if (!p) return bad('no preview plate')
  const point = { id: 'point', x: p.x + p.w / 2, y: p.y + p.h / 2, w: 0, h: 0 }
  const i = await api.ev<number>('__cw.G.B.pads.findIndex((q) => !q.tower)')
  if ((await api.ev<number>(aim(i, '0', point.x, point.y))) > 4) return bad('pad not under it')
  const state = `(() => { const c = __cw; c.tick(1 / 30, false); return { menu: !!c.UI.menu, pad: c.UI.menu ? c.G.B.pads.indexOf(c.UI.menu.pad) : -1,
    towers: c.G.towers.length, manual: c.UI.manual, hover: !!c.UI.hover, called: !(c.G.nextIn > 0.4) } })()`
  interface State {
    menu: boolean
    pad: number
    towers: number
    manual: boolean
    hover: boolean
    called: boolean
  }
  const was = await api.ev<State>(state)
  await api.press(point, r.dpr)
  const now = await api.ev<State>(state)
  if (now.menu) bad('opened a menu')
  if (now.towers !== was.towers) bad('built a tower')
  if (now.manual) bad('took command from the AI')
  if (now.hover) bad('highlights the pad under it')
  if (now.called) bad('called the wave')
  // A menu open on another pad, or an armed tower, is dismissed as by a tap on empty map.
  await api.ev(`(() => { const c = __cw, pad = c.G.B.pads.find((q, j) => j !== ${i} && !q.tower)
    c.UI.menu = { pad, tower: null, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; c.tick(1 / 30, false) })()`)
  await api.press(point, r.dpr)
  const shut = await api.ev<State>(state)
  if (shut.menu) bad('left a menu open, or opened one')
  if (shut.towers !== was.towers || shut.manual) bad('with a menu open, reached a pad')
  await api.ev(`__cw.UI.armed = 'archer'`)
  await api.press(point, r.dpr)
  if (await api.ev<boolean>('!!__cw.UI.armed')) bad('left a tower armed')
  if ((await api.ev<State>(state)).towers !== was.towers) bad('with a tower armed, built it')
  if (!(await api.ev<boolean>(until('G.spawning')))) return bad('no wave')
  await api.ev(LOOK)
  await api.press(point, r.dpr)
  const after = await api.ev<State>(state)
  if (after.pad !== i) bad('the same point opens no menu once the plate is gone')
  await api.ev('__cw.UI.closeMenu(); __cw.UI.setManual(false); __cw.lock = null')
}

interface Menu {
  rect: Rect | null
  preview: Rect | null
  spawning: boolean
}
const MENU = `(() => { const c = __cw; c.FX.shake = 0; c.tick(1 / 30, false)
  return { rect: c.UI.menuRect, preview: c.UI.plates.find((q) => q.id === 'preview') || null, spawning: c.G.spawning } })()`
const OPEN = `(() => { const c = __cw, pad = c.G.B.pads[0]; c.UI.menu = { pad, tower: pad.tower, t: 1, focus: 0, sel: null, psel: null, sellArm: false } })()`
const LIFT = 'Math.min(3.6, pad.tower.mounts.top)'
// No gold, so the AI does not upgrade the tower whose menu is open.
const BROKE = (cond: string) =>
  `(() => { const G = __cw.G; for (let i = 0; i < 6000 && !(${cond}); i++) { G.lives = G.maxLives; G.gold = 0; __cw.step(1 / 30) } G.gold = 0; return !!(${cond}) })()`

/** A tower menu that stays open does not move when the preview comes or goes. */
async function menuHolds(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' open menu: ' + m)
  }
  await api.ev(`__cw.build(0, 'archer', 0); __cw.UI.titleT = 16`)
  if (!(await api.ev<boolean>(BROKE(GAP)))) return bad('no gap')
  await api.ev(OPEN)
  const first = await api.ev<Menu>(MENU)
  const r = await api.ev<Look>(LOOK)
  const wave = r.plates.find((q) => q.id === 'wave')!
  const s = await api.ev<number>('__cw.UI.s')
  // Halfway into the band where the menu fits above the pad only while the preview is gone.
  const y = wave.y + wave.h + first.rect!.h + 22 * s
  await api.ev('__cw.UI.closeMenu()')
  if ((await api.ev<number>(aim(0, LIFT, r.W / 2, y))) > 4) return bad('pad not aimed')
  await api.ev(OPEN)
  const gap = await api.ev<Menu>(MENU)
  if (!gap.preview || overlaps(gap.rect!, gap.preview)) bad('opened under the preview')
  await api.ev('__cw.G.nextIn = 0.01')
  const wav = await api.ev<Menu>(MENU)
  if (!wav.spawning || wav.preview) return bad('no wave')
  if (wav.rect!.y !== gap.rect!.y)
    bad('moved from ' + gap.rect!.y + ' to ' + wav.rect!.y + ' when the wave started')
  await api.ev('__cw.UI.closeMenu()')
  await api.ev(OPEN)
  const open = await api.ev<Menu>(MENU)
  await api.ev('__cw.G.queue.length = 0')
  const next = await api.ev<Menu>(MENU)
  if (!next.preview) return bad('no next gap')
  if (next.rect!.y !== open.rect!.y)
    bad('moved from ' + open.rect!.y + ' to ' + next.rect!.y + ' when the gap started')
}

// Where pad 0 and its menu are drawn. y is the point the menu is placed from, over the tower's top.
const PLACE = `(() => { const c = __cw, pad = c.G.B.pads[0]; c.FX.shake = 0; c.tick(1 / 30, false)
  const r = c.UI.menuRect, p = c.UI.proj(pad.x, pad.y + ${LIFT}, pad.z)
  return { rect: r, y: p.y, hudTop: c.R.hudTop, s: c.UI.s, W: c.R.dw, H: c.R.dh,
    covered: !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h } })()`
interface Place {
  rect: Rect | null
  y: number
  hudTop: number
  s: number
  W: number
  H: number
  covered: boolean
}

/** An open tower menu still picks its side from where the pad is now, after the camera pans. */
async function menuPans(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' open menu after a pan: ' + m)
  }
  await api.ev(`__cw.build(0, 'archer', 0); __cw.UI.titleT = 16`)
  if (!(await api.ev<boolean>(BROKE('G.spawning')))) return bad('no wave')
  await api.ev(OPEN)
  const first = await api.ev<Place>(PLACE)
  await api.ev('__cw.UI.closeMenu()')
  const { hudTop, s, W } = first,
    h = first.rect!.h
  if ((await api.ev<number>(aim(0, LIFT, W / 2, hudTop + h + 35 * s))) > 4) return bad('not aimed')
  await api.ev(OPEN)
  const low = await api.ev<Place>(PLACE)
  if (low.rect!.y >= low.y || low.covered) bad('did not open above its pad')
  if ((await api.ev<number>(aim(0, LIFT, W / 2, hudTop + h / 2))) > 4) return bad('not aimed')
  const high = await api.ev<Place>(PLACE)
  if (high.rect!.y <= high.y) bad('did not flip below its pad')
  if (high.covered) bad('covers its tower')
}

/** With no preview, a menu below its pad leaves the screen with it. */
async function menuLeaves(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' open menu off the top: ' + m)
  }
  await api.ev(`__cw.build(0, 'archer', 0); __cw.UI.titleT = 16`)
  if (!(await api.ev<boolean>(BROKE('G.spawning')))) return bad('no wave')
  await api.ev(OPEN)
  const first = await api.ev<Place>(PLACE)
  const off = -60 * first.s
  if ((await api.ev<number>(aim(0, LIFT, first.W / 2, off))) > 4)
    return bad('the camera cannot put the pad ' + off + ' px up')
  const r = await api.ev<Place>(PLACE)
  if (r.rect!.y !== Math.round(r.y + 26 * r.s) || r.rect!.y >= 0)
    bad('at y ' + r.rect!.y + ', the pad at ' + Math.round(r.y))
}

/** A menu opened with the preview showing still fits its pad after the phone turns sideways. */
async function menuRotates(api: Api, view: View) {
  const bad = (m: string) => {
    fails.push(view.name + ' open menu after turning sideways: ' + m)
  }
  await api.ev(`__cw.build(0, 'archer', 0); __cw.UI.titleT = 16`)
  if (!(await api.ev<boolean>(BROKE(GAP)))) return bad('no gap')
  await api.ev(OPEN)
  const first = await api.ev<Place>(PLACE)
  await api.ev('__cw.UI.closeMenu()')
  const tall = first.hudTop + first.rect!.h + 75 * first.s
  if ((await api.ev<number>(aim(0, LIFT, first.W / 2, tall))) > 4) return bad('not aimed')
  await api.ev(OPEN)
  await api.ev(PLACE)
  await api.resize(view.h, view.w)
  const turned = await api.ev<Place>(PLACE)
  if (turned.W <= turned.H) return bad('did not turn')
  const wide = turned.hudTop + turned.rect!.h + 38 * turned.s
  if ((await api.ev<number>(aim(0, LIFT, turned.W / 2, wide))) > 4) return bad('not aimed')
  const r = await api.ev<Place>(PLACE)
  if (r.covered) bad('covers its tower')
  if (r.rect!.y < r.hudTop) bad('covers the HUD bar')
}

type Bad = (m: string) => void

/** Aims pad 0 so that the point its menu is placed from is y canvas px down the middle of the screen. */
async function aimAt(api: Api, bad: Bad, m: Place, y: number) {
  if ((await api.ev<number>(aim(0, LIFT, m.W / 2, y))) <= 4) return true
  bad('the camera cannot put the pad at ' + Math.round(y))
  return false
}

/** Builds on pad 0 and opens its menu in a gap, with the pad at the height `at` picks. */
async function openInGap(api: Api, bad: Bad, at: (m: Place) => number) {
  await api.ev(`__cw.build(0, 'archer', 0); __cw.UI.titleT = 16`)
  if (!(await api.ev<boolean>(BROKE(GAP)))) return void bad('no gap')
  await api.ev(OPEN)
  const first = await api.ev<Place>(PLACE)
  await api.ev('__cw.UI.closeMenu()')
  if (!(await aimAt(api, bad, first, at(first)))) return
  await api.ev(OPEN)
  return api.ev<Place>(PLACE)
}

async function startWave(api: Api, bad: Bad) {
  await api.ev('__cw.G.nextIn = 0.01')
  const m = await api.ev<Menu>(MENU)
  if (m.spawning && !m.preview) return true
  bad('no wave')
  return false
}

// How far under its usual place below the pad a menu is drawn.
const offsetOf = (m: Place) => m.rect!.y - Math.round(m.y + 26 * m.s)

/** Pans the pad off the top: the menu goes with it, at the offset it is given. */
async function leavesWith(api: Api, bad: Bad, open: Place, offset: number) {
  if (!(await aimAt(api, bad, open, -60 * open.s))) return
  const r = await api.ev<Place>(PLACE)
  const want = Math.round(r.y + 26 * r.s) + offset
  if (Math.abs(r.rect!.y - want) > 1 || r.rect!.y >= 0)
    bad('at y ' + r.rect!.y + ', want ' + want + ', the pad at ' + Math.round(r.y))
}

/** A menu opened below its pad in a gap leaves with it, keeping any push it got from the preview. */
async function gapMenuLeaves(api: Api, tag: string, lift: number, pushed: boolean) {
  const bad = (m: string) => {
    fails.push(tag + (pushed ? ' pushed' : ' unpushed') + ' menu off the top: ' + m)
  }
  const open = await openInGap(api, bad, (m) => m.hudTop + lift * m.s)
  if (!open) return
  const offset = offsetOf(open)
  if (pushed ? offset <= 0 : offset !== 0) return bad('opened at offset ' + offset)
  if (await startWave(api, bad)) await leavesWith(api, bad, open, offset)
}

/** A menu opened above its pad in a gap has no offset to keep when it leaves. */
async function aboveMenuLeaves(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' menu above its pad, off the top: ' + m)
  }
  const open = await openInGap(api, bad, (m) => m.hudTop + m.rect!.h + 75 * m.s)
  if (!open) return
  if (open.rect!.y + open.rect!.h > open.y) return bad('did not open above its pad')
  if (await startWave(api, bad)) await leavesWith(api, bad, open, 0)
}

/** A pushed menu does not hang below its usual place once its pad is lower than the push. */
async function pushedMenuCatchesUp(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' pushed menu, pad moved down: ' + m)
  }
  const open = await openInGap(api, bad, (m) => m.hudTop - 10 * m.s)
  if (!open) return
  if (offsetOf(open) <= 0) return bad('opened at offset ' + offsetOf(open))
  await api.ev('__cw.G.nextIn = 6')
  if (!(await aimAt(api, bad, open, 110 * open.s))) return
  const r = await api.ev<Place>(PLACE)
  if (Math.abs(offsetOf(r)) > 1) bad(offsetOf(r) + ' px below its usual place')
}

/** A tap on a menu that covers the wave plate stays on the menu. */
async function menuCoversWavePlate(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' tap on a menu over the wave plate: ' + m)
  }
  const open = await openInGap(api, bad, (m) => m.hudTop - 10 * m.s)
  if (!open) return
  await api.ev('__cw.G.nextIn = 6')
  if (!(await aimAt(api, bad, open, 0))) return
  const menu = (await api.ev<Place>(PLACE)).rect!
  const look = await api.ev<Look>(LOOK)
  const wave = look.hud.find((q) => q.id === 'wave')
  if (!wave || !overlaps(menu, wave)) return bad('the menu does not cover the wave plate')
  // The title row of the menu, which has no button.
  const y = Math.max(menu.y, wave.y) + 4 * open.s
  const point = { id: 'point', x: menu.x + menu.w / 2, y, w: 0, h: 0 }
  await api.ev('__cw.G.nextIn = 6')
  await api.press(point, look.dpr)
  if ((await api.ev<number>('__cw.G.nextIn')) < 5) return bad('called the wave')
  if (!(await api.ev<boolean>('__cw.UI.menu?.pad === __cw.G.B.pads[0]'))) bad('closed the menu')
  await api.ev('__cw.UI.closeMenu(); __cw.tick(1 / 30, false)')
  await api.press(point, look.dpr)
  if ((await api.ev<number>('__cw.G.nextIn')) > 0.4) bad('with no menu, did not call the wave')
}

/** A pushed menu stays fully on screen as its pad goes down, in the gap and in the wave. */
async function pushedMenuStaysOn(api: Api, tag: string) {
  const bad = (m: string) => {
    fails.push(tag + ' pushed menu near the bottom: ' + m)
  }
  const open = await openInGap(api, bad, (m) => m.hudTop - 10 * m.s)
  if (!open) return
  if (offsetOf(open) <= 0) return bad('opened at offset ' + offsetOf(open))
  const bottom = open.H - (await api.ev<number>('__cw.R.safe[3] || 0'))
  const heights = [0.5, 0.65, 0.75, 0.85, 0.95, 1].map((f) => f * bottom)
  // The last height where the menu still fits below its pad, but not with its push added.
  heights.push(bottom - open.rect!.h - 31 * open.s)
  for (const phase of ['gap', 'wave']) {
    if (phase === 'wave' && !(await startWave(api, bad))) return
    for (const y of heights) {
      // Keeps the gap from running out while the camera is aimed.
      if (phase === 'gap') await api.ev('__cw.G.nextIn = 6')
      if (!(await aimAt(api, bad, open, y))) return
      const { rect } = await api.ev<Place>(PLACE)
      if (!rect) return bad('closed')
      if (rect.y < 0 || rect.y + rect.h > bottom)
        bad(phase + ', from ' + rect.y + ' to ' + (rect.y + rect.h) + ' of ' + bottom)
    }
  }
}

async function run(view: View) {
  const tag = view.name
  await onPage(view, async (api) => {
    noPlate(await api.ev<Look>(LOOK), tag + ' before the first wave')
    if (!(await api.ev<boolean>(until(GAP)))) return void fails.push(tag + ': no gap')
    // The title card and the LEADERBOARD button are up for the first 7 s.
    await api.ev('__cw.UI.titleT = 1')
    await sleep(200)
    const early = await api.ev<Look>(LOOK)
    if (!early.plates.some((q) => q.id === 'board' || q.id === 'leaderboard' || q.id === 'lb'))
      fails.push(tag + ': no LEADERBOARD button to check, ' + early.plates.map((q) => q.id).join())
    checkPlate(early, tag + ' with the title card')
    await api.ev('__cw.UI.titleT = 16')
    const gap = await api.ev<Look>(LOOK)
    checkPlate(gap, tag + ' gap')
    await api.shot(tag)
    await spawnsShown(api, gap.next, tag + ' gap')

    if (!(await api.ev<boolean>(until(GAP)))) return void fails.push(tag + ': no second gap')
    await callEarly(api, tag + ' called early')

    await api.ev('__cw.UI.setManual(false)')
    if (!(await api.ev<boolean>(until(GAP)))) return void fails.push(tag + ': no third gap')
    await api.ev(MANY)
    const many = await api.ev<Look>(LOOK)
    checkPlate(many, tag + ' 15 types')
    const more = many.texts.map((t) => t.str).filter((str) => /^\+\d+$/.test(str))
    if (many.icons.length !== 5 || more.join() !== '+10')
      fails.push(
        tag + ' 15 types: ' + many.icons.length + ' faces and ' + more.join() + ', want 5 and +10',
      )

    await api.ev('__cw.G.lives = 0; __cw.tick(1 / 30, false)')
    const dead = await api.ev<Look>(LOOK)
    if (dead.phase !== 'defeat') fails.push(tag + ': no defeat, phase ' + dead.phase)
    noPlate(dead, tag + ' after a defeat')
  })
  await onPage(view, async (api) => {
    // The first wave is then wave 6, so the game queues the boss wave after it.
    await api.ev('__cw.G.k = 5')
    if (!(await api.ev<boolean>(until(GAP)))) return void fails.push(tag + ': no gap before a boss')
    await api.ev('__cw.UI.titleT = 16')
    const r = await api.ev<Look>(LOOK)
    checkPlate(r, tag + ' boss next')
    if (r.k !== 6 || !r.texts.some((t) => t.str === 'BOSS'))
      fails.push(tag + ' boss next: no BOSS after wave ' + r.k)
    await api.shot(tag + '-boss')
    await callEarly(api, tag + ' boss next')
  })
  await onPage(view, (api) => swallows(api, tag))
  if (view.name === 'sideways') await onPage(view, (api) => pushedMenuStaysOn(api, tag))
  if (view.name !== 'phone') return
  await onPage(view, (api) => menuHolds(api, tag))
  await onPage(view, (api) => menuPans(api, tag))
  await onPage(view, (api) => menuLeaves(api, tag))
  await onPage(view, (api) => menuRotates(api, view))
  await onPage(view, (api) => gapMenuLeaves(api, tag, 50, false))
  await onPage(view, (api) => gapMenuLeaves(api, tag, -10, true))
  await onPage(view, (api) => aboveMenuLeaves(api, tag))
  await onPage(view, (api) => pushedMenuStaysOn(api, tag))
  await onPage(view, (api) => pushedMenuCatchesUp(api, tag))
  await onPage(view, (api) => menuCoversWavePlate(api, tag))
}

try {
  srv = await servePage({ file: true })
  for (const view of VIEWS) await run(view)
} catch (e) {
  fails.push(e instanceof Error ? e.message : String(e))
}
await srv?.close()
console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
if (fails.length) process.exitCode = 1
