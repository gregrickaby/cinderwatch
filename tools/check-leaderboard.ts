// Leaderboard check: layout of the Leaderboard button on three screens, then the name entry and board panel drawn on the HUD canvas.
// A player's defeat opens the initials entry after the banner and holds defeat until Save or Skip, an AI defeat never does, a blocked name is refused with nothing posted, taps never reach the game underneath, and Save posts {name, wave}. fetch is stubbed in the page, so nothing reaches the live board.
// Usage: SHOTS=<dir> node tools/check-leaderboard.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. URL=<address> checks a page that is already served.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { launchChrome } from './chrome.ts'
import { colorBox } from './hud-pixels.ts'
import { inParallel, type Case } from './parallel.ts'
import { servePage, type Served } from './serve.ts'
import { RATIOS, type Screen } from './upright-windows.ts'
let srv: Served | undefined
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'cinderwatch-lb-shots')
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
interface Row {
  label: string
  name: string
}
interface LbState {
  mode: string
  blink?: boolean
  name: string
  msg: string
  cursor: number
  over?: boolean
  rows?: Row[]
}
interface Post {
  name: string
  wave: number
}
interface Point {
  x: number
  y: number
}
interface LbLayout {
  lb: Rect | null
  others: (Rect & { id: string })[]
  cmd: Rect
  W: number
  H: number
}
interface OverScreen {
  plates: number
  lb: boolean
  ids: string[]
  touch: boolean
  hits: (Rect & { id: string })[]
}
interface Api {
  ev: (e: string) => Promise<unknown>
  tick: (n: number, dt?: number) => Promise<unknown>
  state: () => Promise<LbState>
  rect: (rid: string) => Promise<Rect | null>
  key: (key: string) => Promise<void>
  dpr: number
  touch: boolean
  size: (w: number, h: number) => Promise<void>
  tapAt: (dx: number, dy: number) => Promise<void>
  tap: (rid: string) => Promise<void>
  shot: (name: string) => Promise<void>
}
const STUB = `(() => {
  window.__posts = []
  window.__shares = []
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: (d) => (window.__shares.push({ text: d.text, url: d.url }), Promise.resolve()),
  })
  if (location.hash.includes('best7=1')) localStorage.setItem('cinderwatch.best7', '99')
  const real = window.fetch.bind(window)
  const full = location.hash.includes('full=1')
  const board = location.hash.includes('empty=1')
    ? []
    : full
    ? Array.from({ length: 10 }, (_, i) => ({ name: 'AB' + String.fromCharCode(65 + i), wave: 400 - i * 10 }))
    : [{ name: 'ASH', wave: 12 }, { name: 'EMB', wave: 9 }, { name: 'CIN', wave: 5 }]
  window.fetch = async (u, o) => {
    if (!String(u).endsWith('/scores')) return real(u, o)
    if (o && o.method === 'POST') {
      const b = JSON.parse(o.body)
      window.__posts.push(b)
      if (location.hash.includes('busy=1')) return new Response('{}', { status: 429 })
      return new Response(JSON.stringify({ scores: [...board, b].sort((x, y) => y.wave - x.wave) }), { status: 200 })
    }
    return new Response(JSON.stringify({ scores: board }), { status: 200 })
  }
})()`
const KEYS: Record<string, number> = {
  ArrowUp: 38,
  ArrowDown: 40,
  ArrowLeft: 37,
  ArrowRight: 39,
  Enter: 13,
  Escape: 27,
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
  const page = await launchChrome({
    flags: GL.concat(['--window-size=' + w + ',' + h, '--force-device-scale-factor=1']),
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
      // advance the game n steps and redraw the HUD
      tick: (n: number, dt = 1 / 30) =>
        ev(
          `(() => { for (let i = 0; i < ${n}; i++) __cw.tick(${dt}, false); __cw.tick(0.0001, true) })()`,
        ),
      state: () => ev('__cw.UI.lbState()') as Promise<LbState>,
      rect: async (rid: string) => {
        const hud = (await ev(
          '__cw.UI.hud.map((r) => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h }))',
        )) as (Rect & { id: string })[]
        const r = hud.find((h) => h.id === rid)
        return r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null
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
      // turns the emulated screen and waits for the canvas to follow
      size: async (w2: number, h2: number) => {
        await send('Emulation.setDeviceMetricsOverride', {
          width: w2,
          height: h2,
          deviceScaleFactor: dpr,
          mobile: touch,
        })
        for (let i = 0; i < 40; i++) {
          await sleep(100)
          await api.tick(1)
          if (await ev(`__cw.R.dw === ${w2 * dpr} && __cw.R.dh === ${h2 * dpr}`)) return
        }
        throw new Error('the canvas did not resize to ' + w2 + 'x' + h2)
      },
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
    return out
  } finally {
    await page.close()
  }
}

const hit = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

async function layoutCase(a: Api, shotName: string | null) {
  let r: LbLayout | null = null
  for (let i = 0; i < 40 && !(r && r.lb); i++) {
    await a.tick(1)
    await sleep(100)
    r = (await a.ev(`(() => {
      const U = __cw.UI
      return { lb: U.lbRect ? { x: U.lbRect.x, y: U.lbRect.y, w: U.lbRect.w, h: U.lbRect.h } : null,
        others: U.plates.concat(U.hud).filter((p) => p.id !== 'lb').map((p) => ({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h })),
        cmd: U.cmdRect && { x: U.cmdRect.x, y: U.cmdRect.y, w: U.cmdRect.w, h: U.cmdRect.h },
        W: __cw.R.dw, H: __cw.R.dh }
    })()`)) as LbLayout
  }
  const fails: string[] = []
  if (!r || !r.lb) return ['Leaderboard button never appeared']
  if (r.lb.y < r.cmd.y + r.cmd.h) fails.push('button is not below the commander plate')
  if (r.lb.x < 0 || r.lb.x + r.lb.w > r.W || r.lb.y + r.lb.h > r.H)
    fails.push('button is off screen')
  for (const o of r.others) if (hit(r.lb, o)) fails.push('button overlaps ' + o.id)
  if (shotName) await a.shot(shotName)
  return fails
}

// Game over screen: no gameplay HUD is drawn, and on touch every arrow and letter is a 44 CSS px target that overlaps no other.
async function overScreenChecks(a: Api) {
  const f: string[] = [],
    r = (await a.ev(`(() => {
      const U = __cw.UI
      return { plates: U.plates.length, lb: !!U.lbRect, ids: U.hud.map((r) => r.id), touch: U.touch,
        hits: U.hud.filter((r) => /^lb-(up|down|letter)/.test(r.id)).map((r) => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h })) }
    })()`)) as OverScreen
  if (r.plates) f.push('gameplay plates were drawn during game over')
  if (r.lb) f.push('the Leaderboard button was drawn during game over')
  const bad = r.ids.filter((id) => !id.startsWith('lb-'))
  if (bad.length) f.push('gameplay HUD rects during game over: ' + bad.join(','))
  if (a.dpr > 1) {
    if (!r.touch) f.push('touch emulation did not set U.touch')
    const min = 44 * a.dpr
    for (const x of r.hits)
      if (x.w < min - 1 || x.h < min - 1)
        f.push(x.id + ' hit rect is ' + x.w + 'x' + x.h + ', under 44 CSS px')
    for (let i = 0; i < r.hits.length; i++)
      for (let j = i + 1; j < r.hits.length; j++)
        if (hit(r.hits[i]!, r.hits[j]!)) f.push(r.hits[i]!.id + ' overlaps ' + r.hits[j]!.id)
  }
  return f
}

// Initials entry: every hit rect is on screen, at least 44 CSS px each way, and overlaps no other.
async function entryLayout(a: Api, when: string) {
  const r = (await a.ev(`(() => ({
    W: __cw.R.dw, H: __cw.R.dh, touch: __cw.UI.touch, safe: __cw.R.safe,
    rects: __cw.UI.hud.filter((q) => q.id !== 'lb-backdrop').map((q) => ({ id: q.id, x: q.x, y: q.y, w: q.w, h: q.h })),
  }))()`)) as {
    W: number
    H: number
    touch: boolean
    safe: [number, number, number, number]
    rects: (Rect & { id: string })[]
  }
  const f: string[] = [],
    ids = r.rects.map((q) => q.id),
    min = 44 * a.dpr
  if (r.touch !== a.touch) f.push('U.touch was ' + r.touch)
  for (const id of ['up', 'down', 'letter'].flatMap((n) => [0, 1, 2].map((i) => 'lb-' + n + i)))
    if (!ids.includes(id)) f.push(id + ' missing')
  for (const id of ['lb-save', 'lb-skip', 'lb-play']) if (!ids.includes(id)) f.push(id + ' missing')
  r.rects.forEach((q, i) => {
    const [, top, , bottom] = r.safe
    if (q.x < 0 || q.y < top || q.x + q.w > r.W || q.y + q.h > r.H - bottom)
      f.push(q.id + ' is off screen')
    if (q.w < min - 1 || q.h < min - 1)
      f.push(q.id + ' hit rect is ' + q.w + 'x' + q.h + ', under 44 CSS px')
    for (const o of r.rects.slice(0, i)) if (hit(q, o)) f.push(q.id + ' overlaps ' + o.id)
  })
  return f.map((x) => x + when)
}

// The box around the HUD canvas pixels in the error message's color.
const errorText = (a: Api) => colorBox(a.ev, [229, 85, 60])

// The waves line is the only amber above the letters, and left of the buttons where they sit beside.
async function wavesDrawn(a: Api, across = false) {
  const up = await a.rect('lb-up0'),
    save = await a.rect('lb-save')
  if (!up || !save) return ['lb-up0 or lb-save missing']
  const waves = await colorBox(a.ev, [232, 176, 74], {
    right: across ? undefined : save.x,
    below: up.y,
  })
  return waves ? [] : ['the waves line was not drawn']
}

// The message is drawn whole on the screen, clear of the three buttons.
async function messageDrawn(a: Api) {
  const m = await errorText(a)
  if (!m) return ['the message was not drawn']
  const f = m.inside ? [] : ['the message reaches the edge of the screen']
  for (const id of ['lb-save', 'lb-skip', 'lb-play']) {
    const r = await a.rect(id)
    if (r && hit(m, r)) f.push('the message runs under ' + id)
  }
  // A message on two lines keeps a clear layout unit above a SAVE below it.
  const unit = Math.round(a.dpr),
    save = await a.rect('lb-save')
  if (save && m.h > 16 * unit && m.x < save.x + save.w && save.x < m.x + m.w)
    if (save.y - (m.y + m.h) < unit) f.push('the wrapped message touches lb-save')
  return f
}

// SAVE, SKIP and PLAY AGAIN are on screen and don't overlap each other.
async function buttonsClear(a: Api) {
  const f: string[] = [],
    seen: (Rect & { id: string })[] = [],
    [W, H] = (await a.ev('[__cw.R.dw, __cw.R.dh]')) as [number, number]
  for (const id of ['lb-save', 'lb-skip', 'lb-play']) {
    const r = await a.rect(id)
    if (!r) {
      f.push(id + ' missing')
      continue
    }
    if (r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > H) f.push(id + ' is off screen')
    for (const o of seen) if (hit(r, o)) f.push(id + ' overlaps ' + o.id)
    seen.push({ id, ...r })
  }
  return f
}

// The initials entry, without and with a message under the letters.
async function entryCase(a: Api, size: string, waves?: 'left' | 'across') {
  await defeat(a, true)
  await a.tick(100)
  if ((await a.state()).mode !== 'entry') return ['entry did not open']
  const f = await entryLayout(a, '')
  if (waves) f.push(...(await wavesDrawn(a, waves === 'across')))
  await a.shot('over-entry-' + size)
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 10; k++) await a.key('ArrowUp')
    if (i < 2) await a.key('ArrowRight')
  }
  if (await errorText(a)) f.push('the message color was on screen before the message')
  await a.key('Enter')
  const s = await a.state()
  if (s.msg !== 'That name is not allowed.') f.push('blocked name message was: ' + s.msg)
  f.push(...(await messageDrawn(a)))
  f.push(...(await entryLayout(a, ' with a message')))
  await a.shot('over-entry-msg-' + size)
  return f
}

// The 429 reply under the letters: drawn whole at full size, clear of the letters and buttons, which don't move.
async function busyCase(a: Api, size: string) {
  await defeat(a, true)
  await a.tick(100)
  if ((await a.state()).mode !== 'entry') return ['entry did not open']
  const buttons = async () =>
    JSON.stringify([await a.rect('lb-save'), await a.rect('lb-skip'), await a.rect('lb-play')])
  const before = await buttons()
  await a.tap('lb-save')
  await sleep(300)
  await a.tick(1)
  const s = await a.state()
  if (s.msg !== 'Too many tries. Wait a minute.') return ['the message was: ' + s.msg]
  await a.shot('over-entry-busy-' + size)
  const f = await messageDrawn(a)
  const m = await errorText(a)
  if (!m) return f
  // A second line starts 16 layout units down, so this box holds the first line alone.
  const line = await colorBox(a.ev, [229, 85, 60], { below: m.y + 16 * Math.round(a.dpr) })
  if (line!.h < 14 * a.dpr) f.push('a line of the message is ' + line!.h + ' px tall')
  for (const i of [0, 1, 2]) {
    const r = await a.rect('lb-letter' + i)
    if (r && hit(m, r)) f.push('the message runs into lb-letter' + i)
  }
  if ((await buttons()) !== before) f.push('a button moved when the message appeared')
  // The green heading starts below GAME OVER's shadow.
  const shadow = await colorBox(a.ev, [122, 42, 20]),
    head = await colorBox(a.ev, [159, 208, 138])
  if (!shadow || !head) f.push('GAME OVER or the heading was not drawn')
  else if (head.y < shadow.y + shadow.h) f.push('the heading runs into the GAME OVER shadow')
  return f.concat(await buttonsClear(a))
}

// A tap on one of the three buttons does its own job and no other.
async function tapCase(a: Api, id: string, want: [number, string, string], across = 0.5) {
  await defeat(a, true)
  await a.tick(100)
  if ((await a.state()).mode !== 'entry') return ['entry did not open']
  const r = await a.rect(id)
  if (!r) return [id + ' missing']
  await a.tapAt(Math.round(r.x + r.w * across), Math.round(r.y + r.h / 2))
  await sleep(300)
  await a.tick(2)
  const got = [await a.ev('__posts.length'), (await a.state()).mode, await a.ev('__cw.G.phase')]
  return JSON.stringify(got) === JSON.stringify(want)
    ? []
    : [
        'the tap gave [posts, mode, phase] ' +
          JSON.stringify(got) +
          ', wanted ' +
          JSON.stringify(want),
      ]
}

// Ends the run with `cleared` waves counted toward the score.
async function defeat(a: Api, manual: boolean, cleared = 12) {
  await a.ev(
    `(() => { __cw.UI.setManual(${manual}); __cw.score.cleared = ${cleared}; __cw.G.lives = 0; __cw.tick(1 / 30, false) })()`,
  )
  return a.ev('__cw.G.phase')
}

// Plays the real game until wave `target` is running, clearing each wave at once with full lives.
async function playTo(a: Api, target: number) {
  const at = await a.ev(`(() => {
    const G = __cw.G
    const wave = () => (G.phase === 'play' ? G.level * __cw.WPL + G.k : 0)
    for (let i = 0; i < 20000 && wave() < ${target}; i++) {
      G.lives = G.maxLives
      G.mons.length = 0
      G.queue.length = 0
      if (!G.spawning && G.nextIn > 0) G.nextIn = 0
      __cw.step(0.1)
    }
    return wave()
  })()`)
  if (at !== target) throw new Error('wanted wave ' + target + ', got ' + String(at))
}

const command = (a: Api, manual: boolean) => a.ev(`__cw.UI.setManual(${manual})`)

// Defeats with the score the game counted itself.
const lose = (a: Api) => a.ev('(() => { __cw.G.lives = 0; __cw.tick(1 / 30, false) })()')

const counted = async (a: Api) => (await a.ev('__cw.score.cleared')) as number

const stored = async (a: Api) =>
  (await a.ev(
    `[localStorage.getItem('cinderwatch.bestCleared'), localStorage.getItem('cinderwatch.best7'), __cw.G.best]`,
  )) as [string | null, string | null, number]

// Plays to wave 7, kills the boss once it is out with an escort on the road, waits for it to die and spawning to end, then leaves one escort, kept as window.__escort.
// Returns what failed to be set up, or ''. The AI never gets to think, so it builds nothing that could kill the escort.
async function beatBoss(a: Api, manual: boolean) {
  await command(a, manual)
  await a.ev('__cw.AI.think = 1e9')
  await playTo(a, 7)
  return (await a.ev(`(() => {
    const c = __cw, G = c.G
    const boss = () => G.mons.find((m) => m.def.boss && !m.dead)
    const escorts = () => G.mons.filter((m) => !m.def.boss && !m.fly && !m.dead)
    G.lives = G.maxLives = 999
    for (let i = 0; i < 600 && G.phase === 'play' && !(boss() && escorts().length); i++) c.step(1 / 30)
    const b = boss()
    if (!b || !escorts().length) return 'no boss with an escort on the road, phase ' + G.phase
    c.hitMonster(b, 1e9, 'blast', 0, 0, null)
    for (let i = 0; i < 900 && G.phase === 'play' && (!b.dead || G.spawning); i++) c.step(1 / 30)
    if (!b.dead) return 'the boss did not die, hp ' + b.hp
    if (G.spawning) return 'spawning did not end'
    if (G.phase !== 'play') return 'the phase was ' + G.phase + ' before the last step, wanted play'
    const escort = escorts()[0]
    G.mons.splice(0, G.mons.length, ...(escort ? [escort] : []))
    window.__escort = escort
    const alive = G.mons.filter((m) => !m.dead).length
    if (alive !== 1) return alive + ' escorts alive, wanted 1'
    if (c.UI.manual !== ${manual}) return 'the wrong commander, manual ' + c.UI.manual
    return ''
  })()`)) as string
}

// Beats the boss, runs `last` in the page, then steps until the phase leaves play and compares the phase, lives and cleared count.
async function bossWaveEnd(
  a: Api,
  manual: boolean,
  last: string,
  want: { phase: 'clear' | 'defeat'; counts: number },
) {
  const setup = await beatBoss(a, manual)
  if (setup) return ['setup: ' + setup]
  const before = await counted(a)
  const got = (await a.ev(`(() => {
    const c = __cw, G = c.G
    ${last}
    for (let i = 0; i < 150 && G.phase === 'play'; i++) c.step(1 / 30)
    return { phase: G.phase, lives: G.lives }
  })()`)) as { phase: string; lives: number }
  const after = await counted(a)
  const livesOk = want.phase === 'clear' || got.lives <= 0
  return got.phase === want.phase && livesOk && after === before + want.counts
    ? []
    : [
        'the wave ended in phase ' +
          got.phase +
          ' with ' +
          got.lives +
          ' lives and ' +
          after +
          ' cleared, wanted ' +
          want.phase +
          (want.phase === 'defeat' ? ' with 0 lives or less and ' : ' and ') +
          (before + want.counts) +
          ' cleared',
      ]
}

// Puts the last escort just before the beacon with one life left.
const LAST_LIFE_LEAK = 'G.lives = 1; window.__escort.s = G.B.L - 0.2'

// Beats the boss and lets the 40 s limit clear the wave with the escort alive on the road. Then holds the escort there until the step that takes phaseT past `at`, and leaks it in that step with `lives` left (0 means more than the leak costs).
async function leakInClear(a: Api, manual: boolean, at: number, lives: number) {
  const setup = await beatBoss(a, manual)
  if (setup) return { setup, before: 0, phase: '', lives: 0 }
  const before = await counted(a)
  const got = (await a.ev(`(() => {
    const c = __cw, G = c.G, m = window.__escort, dt = 1 / 30
    const road = Math.min(m.s, G.B.L - 5)
    const hold = () => { G.slowmo = 0; m.s = road; c.step(dt) }
    G.clearT = 40
    hold()
    if (G.phase !== 'clear' || m.dead) return { setup: 'the limit gave phase ' + G.phase + ', escort dead ' + m.dead }
    while (G.phase === 'clear' && G.phaseT + dt <= ${at}) hold()
    const t = G.phaseT
    if (G.phase !== 'clear' || m.dead || t > ${at} || t + dt <= ${at})
      return { setup: 'no step past ${at} s, phase ' + G.phase + ' at ' + t }
    G.lives = ${lives} || m.def.lives + 5
    const had = G.lives
    G.slowmo = 0
    m.s = G.B.L - 0.2
    c.step(dt)
    if (G.lives !== Math.max(0, had - m.def.lives)) return { setup: 'no leak in that step, lives ' + G.lives }
    for (let i = 0; i < 30 && G.phase === 'clear'; i++) c.step(dt)
    return { setup: '', phase: G.phase, lives: G.lives }
  })()`)) as { setup: string; phase: string; lives: number }
  return { ...got, before }
}

// The last life leaks during the clear. A player also gets the game over screen and its Play again; either way the next run starts over.
async function lostInClear(a: Api, manual: boolean, at: number) {
  const got = await leakInClear(a, manual, at, 1)
  if (got.setup) return ['setup: ' + got.setup]
  if (got.phase !== 'defeat' || got.lives !== 0)
    return [
      'the run went on in phase ' + got.phase + ' with ' + got.lives + ' lives, wanted defeat',
    ]
  const f: string[] = []
  const screen = await a.ev('__cw.screen.kind')
  if (screen !== 'none') f.push('the screen after defeat was ' + String(screen) + ', wanted none')
  const after = await counted(a)
  if (manual && after !== got.before + 1)
    f.push('defeat counted ' + after + ' cleared waves, wanted ' + (got.before + 1))
  if ((await a.state()).over !== manual)
    f.push(manual ? 'the game over flow did not start' : 'the AI got the game over flow')
  if (manual) {
    await a.tick(100)
    if ((await a.state()).mode !== 'entry') return [...f, 'the initials entry did not open']
    await a.tap('lb-play')
  }
  const next = await nextRun(a)
  const cleared = await counted(a)
  if (next.phase !== 'play' || next.level !== 0 || cleared !== 0)
    f.push(
      'the next run was phase ' +
        next.phase +
        ', level ' +
        next.level +
        ' with ' +
        cleared +
        ' cleared, wanted play, 0 and 0',
    )
  return f
}

// The cleared screen opens with the escort alive, START closes it, and the last life leaks in the one step before the crumble.
async function leakAfterStart(a: Api) {
  const setup = await beatBoss(a, true)
  if (setup) return ['setup: ' + setup]
  const got = (await a.ev(`(() => {
    const c = __cw, G = c.G, S = c.screen, m = window.__escort, dt = 1 / 30
    const road = Math.min(m.s, G.B.L - 5)
    const hold = () => { G.slowmo = 0; m.s = road; c.step(dt) }
    G.clearT = 40
    for (let i = 0; i < 150 && S.kind !== 'cleared'; i++) hold()
    if (G.phase !== 'clear' || S.kind !== 'cleared' || m.dead || G.phaseT <= 3.2)
      return { setup: 'no cleared screen after 3.2 s, phase ' + G.phase + ' at ' + G.phaseT + ', screen ' + S.kind + ', escort dead ' + m.dead }
    S.done = true
    G.lives = 1
    G.slowmo = 0
    m.s = G.B.L - 0.2
    c.step(dt)
    if (G.lives !== 0) return { setup: 'no leak in that step, lives ' + G.lives }
    return { setup: '', phase: G.phase, screen: S.kind }
  })()`)) as { setup: string; phase: string; screen: string }
  if (got.setup) return ['setup: ' + got.setup]
  if (got.phase !== 'crumble' || got.screen !== 'none')
    return [
      'START gave phase ' + got.phase + ' and screen ' + got.screen + ', wanted crumble and none',
    ]
  const next = await nextRun(a)
  return !next.lost && next.phase === 'play' && next.level === 1
    ? []
    : ['the next battle was phase ' + next.phase + ', level ' + next.level + ', wanted play on 1']
}

// Steps through the crumble and rise to the next battle.
const nextRun = (a: Api) =>
  a.ev(`(() => {
    const c = __cw, G = c.G
    let lost = G.phase === 'defeat'
    for (let i = 0; i < 900 && G.phase !== 'play'; i++) {
      c.step(1 / 30)
      lost ||= G.phase === 'defeat'
    }
    return { phase: G.phase, level: G.level, lost }
  })()`) as Promise<{ phase: string; level: number; lost: boolean }>

;(async () => {
  srv = await servePage()
  const fails: string[] = []
  const add = (tag: string, list: string[]) => list.forEach((f) => fails.push(f + ' (' + tag + ')'))

  for (const [tag, hash, w, h, shot] of [
    ['1487 desk=1', 'desk=1&k=1', 1487, 812, 'title-1487'],
    ['1487 desk=0', 'desk=0&k=1', 1487, 812, null],
    ['390 desk=0', 'desk=0&k=1', 390, 844, 'title-390'],
  ] as [string, string, number, number, string | null][])
    add(tag, await run(hash, w, h, (a) => layoutCase(a, shot)))

  // Player defeat: death beat, fade, then the game over screen with the initials entry. Defeat holds until Play again.
  for (const [tag, w, h, name] of [
    ['player defeat 1487', 1487, 812, 'over-entry-1487'],
    ['player defeat 390', 390, 844, 'over-entry-390'],
  ] as [string, number, number, string][])
    add(
      tag,
      await run('desk=1&k=1', w, h, async (a) => {
        const f: string[] = []
        if ((await defeat(a, true)) !== 'defeat') return ['defeat did not start']
        await a.tick(45)
        let s = await a.state()
        if (s.mode !== 'none') f.push('the screen opened during the death beat')
        await a.tick(30)
        s = await a.state()
        if (s.mode !== 'none') f.push('the screen opened before the fade finished')
        await a.tick(30)
        s = await a.state()
        if (s.mode !== 'entry') return f.concat('entry did not open after the fade, mode ' + s.mode)
        f.push(...(await overScreenChecks(a)))
        await a.tick(300)
        if ((await a.ev('__cw.G.phase')) !== 'defeat')
          f.push('defeat restarted on its own after 10 s')
        const towers = await a.ev('__cw.G.towers.length')
        const pad = (await a.ev(`(() => {
          const U = __cw.UI, r = U.hud.filter((r) => r.id !== 'lb-backdrop')
          const x0 = Math.min(...r.map((q) => q.x)) - 80, x1 = Math.max(...r.map((q) => q.x + q.w)) + 80
          const y0 = Math.min(...r.map((q) => q.y)) - 120, y1 = Math.max(...r.map((q) => q.y + q.h)) + 120
          const pts = __cw.G.B.pads.map((p) => U.proj(p.x, p.y, p.z)).filter((p) => p.x > 0 && p.y > 0 && p.x < __cw.R.dw && p.y < __cw.R.dh)
          const free = pts.find((p) => p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1)
          return free ? { x: Math.round(free.x), y: Math.round(free.y) } : { x: 6, y: __cw.R.dh - 6 }
        })()`)) as Point
        await a.tapAt(pad.x, pad.y)
        if (
          (await a.ev('!!__cw.UI.menu || !!__cw.UI.armed')) ||
          (await a.ev('__cw.G.towers.length')) !== towers
        )
          f.push('a tap reached the game under the screen')
        for (let i = 0; i < 3; i++) {
          for (let k = 0; k < 10; k++) await a.key('ArrowUp')
          if (i < 2) await a.key('ArrowRight')
        }
        s = await a.state()
        if (s.name !== 'KKK') f.push('keys gave ' + s.name + ', wanted KKK')
        await a.key('Enter')
        await sleep(300)
        await a.tick(1)
        s = await a.state()
        if (s.msg !== 'That name is not allowed.') f.push('blocked name message was: ' + s.msg)
        if (s.mode !== 'entry') f.push('entry closed on a blocked name')
        if ((await a.ev('__posts.length')) !== 0) f.push('a blocked name was posted')
        await a.shot(name)
        for (let i = 0; i < 3; i++) await a.key('ArrowLeft')
        if ((await a.state()).cursor !== 0) f.push('Left did not stop at the first letter')
        await a.tap('lb-letter2')
        if ((await a.state()).cursor !== 2) f.push('tapping a letter did not select it')
        await a.tap('lb-up2')
        if ((await a.state()).name !== 'KKL') f.push('up arrow tap gave ' + (await a.state()).name)
        await a.tap('lb-down2')
        await a.tap('lb-down2')
        if ((await a.state()).name !== 'KKJ')
          f.push('down arrow taps gave ' + (await a.state()).name)
        await a.tap('lb-save')
        await sleep(300)
        await a.tick(1)
        s = await a.state()
        const posts = (await a.ev('__posts')) as Post[]
        if (posts.length !== 1 || posts[0]!.name !== 'KKJ' || posts[0]!.wave !== 12)
          f.push('Save posted ' + JSON.stringify(posts))
        if (s.mode !== 'board') f.push('Save did not open the board, mode ' + s.mode)
        if (!s.rows || !s.rows.some((r) => r.name === 'KKJ')) f.push('board lacks the saved row')
        else if (s.rows[0]!.label !== '1ST' || s.rows[3]!.label !== '4TH')
          f.push('saved board lacks 1ST..4TH labels')
        await a.shot(name.replace('entry', 'saved'))
        await a.tick(300)
        if ((await a.ev('__cw.G.phase')) !== 'defeat') f.push('defeat restarted without Play again')
        await a.tap('lb-play')
        await a.tick(2)
        if ((await a.ev('__cw.G.phase')) !== 'crumble') f.push('Play again did not restart the run')
        if ((await a.state()).mode !== 'none') f.push('the screen stayed open after Play again')
        return f
      }),
    )

  // Phone held sideways: the initials entry, without and with a message under the letters.
  for (const [w, h] of [
    [844, 390],
    [667, 375],
    [780, 280],
    [667, 298],
    [460, 360],
    [740, 350],
  ] as [number, number][])
    add(
      'sideways entry ' + w + 'x' + h,
      await run('desk=1&k=1', w, h, (a) =>
        entryCase(a, w + 'x' + h, h >= 350 ? 'left' : undefined),
      ),
    )

  // Short upright window: the same entry checks, several cases at once.
  const upright: Case[] = []
  for (const [w, h] of [
    [320, 480],
    [360, 480],
    [390, 480],
    [599, 480],
    [360, 500],
    [360, 519],
    [360, 520],
    [360, 440],
    [360, 420],
    [360, 400],
    [500, 400],
  ] as [number, number][])
    upright.push([
      'upright entry ' + w + 'x' + h,
      () =>
        run('desk=1&k=1', w, h, (a) => {
          // At these heights the form still has room for the waves line.
          const waves = w === 360 && (h === 480 || h === 420) ? 'across' : undefined
          return entryCase(a, w + 'x' + h, waves)
        }),
    ])

  for (const [tag, w, h, screen] of RATIOS)
    upright.push([
      'upright entry ' + tag,
      () => run('desk=1&k=1', w, h, (a) => entryCase(a, tag.replaceAll(' ', '-')), screen),
    ])

  // Only the three buttons: at 600 wide, and in a mouse window.
  for (const [tag, w, h, mouse] of [
    ['upright entry 600x480', 600, 480, false],
    ['upright entry 360x480 mouse', 360, 480, true],
  ] as [string, number, number, boolean][])
    upright.push([
      tag,
      () =>
        run(
          'desk=1&k=1',
          w,
          h,
          async (a) => {
            await defeat(a, true)
            await a.tick(100)
            if ((await a.state()).mode !== 'entry') return ['entry did not open']
            await a.shot(tag.replaceAll(' ', '-'))
            return buttonsClear(a)
          },
          { mouse },
        ),
    ])

  // The longest message on the form, from a save the server turns away with 429.
  for (const [tag, w, h, screen] of [
    ['320x480', 320, 480, {}],
    ['360x480 1.5', 360, 480, { ratio: 1.5 }],
    ['360x400 1.5', 360, 400, { ratio: 1.5 }],
    ['320x480 1.5', 320, 480, { ratio: 1.5 }],
  ] as [string, number, number, Screen][])
    upright.push([
      'upright entry ' + tag + ' busy',
      () => run('desk=1&k=1&busy=1', w, h, (a) => busyCase(a, tag.replaceAll(' ', '-')), screen),
    ])

  for (const [tag, list] of await inParallel(upright)) add(tag, list)

  add(
    'rotation during entry',
    await run('desk=1&k=1', 390, 844, async (a) => {
      await defeat(a, true)
      await a.tick(100)
      if ((await a.state()).mode !== 'entry') return ['entry did not open']
      await a.tap('lb-up0')
      await a.tap('lb-letter1')
      await a.tap('lb-up1')
      await a.tap('lb-up1')
      const f = await entryLayout(a, ' before turning')
      for (const [w, h, when] of [
        [844, 390, ' turned sideways'],
        [390, 844, ' turned back'],
      ] as [number, number, string][]) {
        await a.size(w, h)
        const s = await a.state()
        if (s.mode !== 'entry' || s.name !== 'BCA' || s.cursor !== 1)
          f.push('entry was ' + JSON.stringify([s.mode, s.name, s.cursor]) + when)
        f.push(...(await entryLayout(a, when)))
      }
      return f
    }),
  )

  // Phone held sideways and short upright window: a tap on each button.
  for (const [tag, w, h] of [
    ['sideways tap ', 844, 390],
    ['upright tap ', 360, 440],
  ] as [string, number, number][])
    for (const [id, posted, mode, phase] of [
      ['lb-save', 1, 'board', 'defeat'],
      ['lb-skip', 0, 'board', 'defeat'],
      ['lb-play', 0, 'none', 'crumble'],
    ] as [string, number, string, string][])
      add(tag + id, await run('desk=1&k=1', w, h, (a) => tapCase(a, id, [posted, mode, phase])))

  // The middle of PLAY AGAIN lies in the gap between SAVE and SKIP, so tap left of it, over SAVE.
  add(
    'upright tap on the left of lb-play',
    await run('desk=1&k=1', 360, 440, (a) => tapCase(a, 'lb-play', [0, 'none', 'crumble'], 0.25)),
  )

  // Skip shows the board; Enter plays again.
  add(
    'skip',
    await run('desk=1&k=1', 1487, 812, async (a) => {
      const f: string[] = []
      await defeat(a, true)
      await a.tick(100)
      if ((await a.state()).mode !== 'entry') return ['entry did not open']
      await a.tap('lb-skip')
      if ((await a.state()).mode !== 'board') f.push('Skip did not open the board')
      if ((await a.ev('__posts.length')) !== 0) f.push('Skip posted a score')
      await a.tick(300)
      if ((await a.ev('__cw.G.phase')) !== 'defeat') f.push('defeat restarted after Skip')
      await a.key('Enter')
      await a.tick(2)
      if ((await a.ev('__cw.G.phase')) !== 'crumble') f.push('Enter did not play again')
      return f
    }),
  )

  // A run that misses the top 10 goes straight to the board.
  for (const [tag, w, h, name] of [
    ['no top 10, 1487', 1487, 812, 'over-board-1487'],
    ['no top 10, 390', 390, 844, 'over-board-390'],
  ] as [string, number, number, string][])
    add(
      tag,
      await run('desk=1&k=1&full=1', w, h, async (a) => {
        const f: string[] = []
        await defeat(a, true)
        await a.tick(100)
        const s = await a.state()
        if (s.mode !== 'board' || !s.over) return ['expected the game over board, got ' + s.mode]
        if (!s.rows || s.rows.length !== 10) f.push('board rows missing')
        else if (s.rows.map((r) => r.label).join() !== '1ST,2ND,3RD,4TH,5TH,6TH,7TH,8TH,9TH,10TH')
          f.push('board labels were ' + s.rows.map((r) => r.label).join())
        f.push(...(await overScreenChecks(a)))
        await a.shot(name)
        await a.tick(300)
        if ((await a.ev('__cw.G.phase')) !== 'defeat') f.push('defeat restarted without Play again')
        await a.tap('lb-play')
        await a.tick(2)
        if ((await a.ev('__cw.G.phase')) !== 'crumble') f.push('Play again did not restart the run')
        return f
      }),
    )

  // The title board panel opens from the button and closes with Escape.
  add(
    'title board',
    await run('desk=1&k=1', 1487, 812, async (a) => {
      const f: string[] = []
      await a.tick(1)
      await a.tick(1)
      await a.tap('lb')
      if ((await a.state()).mode !== 'board') return ['the button did not open the board']
      await a.shot('title-board-1487')
      await a.key('Escape')
      if ((await a.state()).mode !== 'none') f.push('Escape did not close the board')
      return f
    }),
  )

  // AI defeat: no screen, restarts on its own at 4.4 s.
  add(
    'ai defeat',
    await run('desk=1&k=1&ai=1', 1487, 812, async (a) => {
      const f: string[] = []
      await defeat(a, false)
      let opened = false
      for (let i = 0; i < 20; i++) {
        await a.tick(7)
        const s = await a.state()
        if (s.mode !== 'none' || s.over) opened = true
      }
      if (opened) f.push('the game over screen opened on an AI defeat')
      if ((await a.ev('__cw.G.phase')) !== 'crumble') f.push('AI defeat did not restart on its own')
      return f
    }),
  )

  add(
    'takeover during wave 3',
    await run('desk=1', 1487, 812, async (a) => {
      await command(a, false)
      await playTo(a, 3)
      await command(a, true)
      await playTo(a, 5)
      await lose(a)
      await a.tick(100)
      if ((await a.state()).mode !== 'entry') return ['entry did not open']
      await a.key('Enter')
      await sleep(300)
      await a.tick(1)
      const posts = (await a.ev('__posts')) as Post[]
      return posts.length === 1 && posts[0]!.wave === 1
        ? []
        : ['posted ' + JSON.stringify(posts) + ', wanted wave 1']
    }),
  )

  add(
    'no cleared waves',
    await run('desk=1&empty=1', 1487, 812, async (a) => {
      const f: string[] = []
      await command(a, true)
      await lose(a)
      await a.tick(100)
      const s = await a.state()
      if (s.mode !== 'board' || !s.over) return ['expected the game over board, got ' + s.mode]
      await a.tap('lb-share')
      if ((await a.state()).mode !== 'board') f.push('Share score opened the picker')
      const shares = JSON.stringify(await a.ev('__shares'))
      const want = JSON.stringify([
        {
          text: 'Play Cinderwatch with me.',
          url: 'https://gregrickaby.github.io/cinderwatch/',
        },
      ])
      if (shares !== want) f.push('Share score shared ' + shares)
      return f
    }),
  )

  add(
    'best run',
    await run('desk=1&best7=1', 1487, 812, async (a) => {
      const f: string[] = []
      let [best, old, shown] = await stored(a)
      if (shown !== 0) f.push('the old best was read: ' + shown)
      await command(a, false)
      await playTo(a, 4)
      ;[best, old, shown] = await stored(a)
      if (best !== null || shown !== 0) f.push('an AI run set the best to ' + best + ', ' + shown)
      await command(a, true)
      await playTo(a, 6)
      ;[best, old, shown] = await stored(a)
      if (best !== '1' || shown !== 1) f.push('a player run set the best to ' + best + ', ' + shown)
      if (old !== '99') f.push('the old best changed to ' + old)
      return f
    }),
  )

  add(
    'restart',
    await run('desk=1', 1487, 812, async (a) => {
      await command(a, true)
      await playTo(a, 3)
      const before = await counted(a)
      if (before !== 2) return ['counted ' + before + ' before the defeat, wanted 2']
      await lose(a)
      await a.tick(100)
      await a.tap('lb-play')
      await a.ev(
        `(() => { for (let i = 0; i < 900 && __cw.G.phase !== 'play'; i++) __cw.tick(1 / 30, false) })()`,
      )
      if ((await a.ev('__cw.G.phase')) !== 'play') return ['the new run did not start']
      const after = await counted(a)
      return after === 0 ? [] : ['the new run started with ' + after + ' cleared waves']
    }),
  )

  add(
    'handover during wave 2',
    await run('desk=1', 1487, 812, async (a) => {
      await command(a, true)
      await playTo(a, 2)
      await command(a, false)
      await command(a, true)
      await playTo(a, 3)
      const cleared = await counted(a)
      return cleared === 1 ? [] : ['counted ' + cleared + ' cleared waves, wanted 1']
    }),
  )

  add(
    'boss wave',
    await run('desk=1', 1487, 812, async (a) => {
      await command(a, true)
      await playTo(a, 7)
      await a.ev(`(() => { const G = __cw.G
        for (let i = 0; i < 100 && G.phase === 'play'; i++) { G.mons.length = G.queue.length = 0; __cw.step(0.1) } })()`)
      const phase = await a.ev('__cw.G.phase')
      if (phase !== 'clear') return ['the boss wave did not clear, phase is ' + String(phase)]
      const [best] = await stored(a)
      return best === '7' ? [] : ['the best run after the boss was ' + best + ', wanted 7']
    }),
  )

  const boss: Case[] = []
  for (const [tag, manual, last, phase, counts] of [
    ['boss wave last life leaked, player commands', true, LAST_LIFE_LEAK, 'defeat', 0],
    ['boss wave last life leaked, AI commands', false, LAST_LIFE_LEAK, 'defeat', 0],
    ['boss wave no lives at the 40 s limit', true, 'G.lives = 0; G.clearT = 40', 'defeat', 0],
    ['boss wave won on one life', true, 'G.lives = 1; G.mons.length = 0', 'clear', 1],
  ] as [string, boolean, string, 'clear' | 'defeat', number][])
    boss.push([
      tag,
      () => run('desk=1', 1487, 812, (a) => bossWaveEnd(a, manual, last, { phase, counts })),
    ])

  // A manual page runs no frames, so the start screen is dropped by hand.
  const noStartScreen = (a: Api) => a.ev("__cw.screen.kind = 'none'; __cw.screen.done = false")
  for (const [tag, hash, manual, at] of [
    ['boss wave last life leaked in the clear, player commands', 'screens=1', true, 1],
    ['boss wave last life leaked in the clear, AI commands', 'screens=1', false, 1],
    ['boss wave last life leaked as the cleared screen opens', 'screens=1', true, 3.2],
    ['boss wave last life leaked as the crumble starts', 'screens=0', true, 2.6],
  ] as [string, string, boolean, number][])
    boss.push([
      tag,
      () =>
        run('desk=1&' + hash, 1487, 812, async (a) => {
          if (hash === 'screens=1') await noStartScreen(a)
          return lostInClear(a, manual, at)
        }),
    ])

  boss.push([
    'boss wave last life leaked after START',
    () =>
      run('desk=1&screens=1', 1487, 812, async (a) => {
        await noStartScreen(a)
        return leakAfterStart(a)
      }),
  ])

  boss.push([
    'boss wave lives left after a leak in the clear',
    () =>
      run('desk=1', 1487, 812, async (a) => {
        const got = await leakInClear(a, true, 1, 0)
        if (got.setup) return ['setup: ' + got.setup]
        const next = await nextRun(a)
        return !next.lost && next.phase === 'play' && next.level === 1
          ? []
          : [
              'the run ended in phase ' +
                next.phase +
                ', level ' +
                next.level +
                (next.lost ? ' after a defeat' : '') +
                ', wanted play on level 1',
            ]
      }),
  ])

  // At most 3 heavy processes run at once.
  for (const [tag, list] of await inParallel(boss, 3)) add(tag, list)

  add(
    'regular wave no lives as the next wave is due',
    await run('desk=1', 1487, 812, async (a) => {
      await command(a, true)
      await playTo(a, 3)
      const setup = (await a.ev(`(() => { const c = __cw, G = c.G
        G.lives = G.maxLives
        for (let i = 0; i < 100 && G.phase === 'play' && G.spawning; i++) { G.mons.length = G.queue.length = 0; c.step(1 / 30) }
        if (G.phase !== 'play') return 'the phase was ' + G.phase + ', wanted play'
        if (G.spawning) return 'spawning did not end'
        if (G.bossWave) return 'wave ' + G.k + ' was a boss wave'
        return '' })()`)) as string
      if (setup) return ['setup: ' + setup]
      const before = await counted(a)
      const wave = (await a.ev('__cw.G.k')) as number
      const got = (await a.ev(`(() => { const c = __cw, G = c.G
        G.lives = 0
        G.nextIn = 0.001
        c.step(1 / 30)
        return { phase: G.phase, k: G.k } })()`)) as { phase: string; k: number }
      const after = await counted(a)
      return got.phase === 'defeat' && after === before && got.k === wave
        ? []
        : [
            'the step gave phase ' +
              got.phase +
              ', wave ' +
              got.k +
              ' and ' +
              after +
              ' cleared, wanted defeat, wave ' +
              wave +
              ' and ' +
              before +
              ' cleared',
          ]
    }),
  )

  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
