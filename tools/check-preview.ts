// Next wave preview check: between waves a plate under the wave plate shows the queue that then spawns, stays on screen and clear of every other plate and button, and is gone before the first wave, during a wave and after a defeat.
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
    await body({ ev, press, shot })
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
    if (!many.texts.some((t) => /^\+\d+$/.test(t.str))) fails.push(tag + ' 15 types: no +N')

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
