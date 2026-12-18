// Screens check: the start screen holds the first wave until Start; the cleared screen holds the next battlefield.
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

interface Api {
  ev: <T = unknown>(e: string) => Promise<T>
  click: (x: number, y: number) => Promise<void>
  tap: (x: number, y: number) => Promise<void>
  key: (name: 'Enter' | 'Space' | 'a', repeat?: boolean) => Promise<void>
  wheel: (x: number, y: number) => Promise<void>
  start: () => Promise<{ x: number; y: number; w: number; h: number }>
  ck: (c: unknown, m: string) => void
}
interface Opts {
  phone?: boolean
}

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
    if (r.reloaded && attempt < 1) continue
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
  const page = await launchChrome({
    flags: GL.concat([
      '--window-size=' + (opts.phone ? '390,844' : '1440,900'),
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
    if (opts.phone) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 3,
        mobile: true,
        screenOrientation: { type: 'portraitPrimary', angle: 0 },
      })
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
      await send('Emulation.setEmitTouchEventsForMouse', { enabled: false })
    }
    await send('Page.navigate', { url: srv!.url + '#seed=4&' + hash })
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
      key: async (k, repeat = false) => {
        const o =
          k === 'Enter'
            ? { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }
            : k === 'Space'
              ? { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' }
              : { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, text: 'a' }
        await send('Input.dispatchKeyEvent', { type: 'keyDown', autoRepeat: repeat, ...o })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...o })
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

;(async () => {
  srv = await servePage()
  await Promise.all([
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
    clearedGroup('cleared-player', false, false),
    clearedGroup('cleared-ai', true, false),
    clearedGroup('cleared-start', true, true),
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
