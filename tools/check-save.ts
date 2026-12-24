// Saved run check: battlefield 2 is saved, a reload can continue it once, and START, defeat and the URL flags treat the save as they should.
// Usage: node tools/check-save.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. URL=<address> checks a page that is already there.
import { launchChrome, type Page } from './chrome.ts'
import { servePage, type Served } from './serve.ts'

const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const fails: string[] = []
const ck = (c: unknown, m: string) => {
  if (!c) fails.push(m)
}

// The leaderboard is left offline, so nothing reaches the live API.
const OFFLINE = `(() => { const real = window.fetch; window.fetch = (u, o) => new URL(u.url || u, location.href).origin === location.origin || /^(data|blob):/.test(u) ? real(u, o) : Promise.reject(new Error('offline')) })()`

// Steps the game, without drawing, until the test holds. Gives false after 40 game seconds.
const UNTIL = `const until = (done) => { for (let i = 0; i < 1200 && !done(); i++) __cw.step(1 / 30); return done() }`
// Reaches the first play frame of the next battlefield and reads it.
const FIELD = `const field = () => { const G = __cw.G, B = G.B; return { level: G.level, land: B.bio.name, road: JSON.stringify([Array.from(B.px), Array.from(B.pz), B.pads.map((p) => [p.x, p.z, p.s])]), press: G.press, run: G.run, cleared: __cw.score.cleared } }`
const NEXT = `(() => { ${UNTIL}; ${FIELD}; __cw.setPhase('clear'); __cw.setPhase('crumble'); return until(() => __cw.G.phase === 'play') ? field() : null })()`
const CONTINUE = `(() => { ${UNTIL}; ${FIELD}; if (!__cw.continueSaved()) return null; const spent = __cw.savedRun() === null; for (let i = 0; i < 60; i++) __cw.tick(1 / 30, false); const title = __cw.UI.plates.some((p) => p.id === 'title'); until(() => __cw.G.phase === 'rise'); const banner = __cw.UI.msg?.text; if (!until(() => __cw.G.phase === 'play')) return null; const G = __cw.G; return Object.assign(field(), { spent, title, banner, manual: __cw.UI.manual, k: G.k, monsters: G.mons.length, towers: G.towers.length, restart: !!G.restart, advance: !!G.advance }) })()`
const RAW = `localStorage.getItem('cinderwatch.run')`
const PLANT = `localStorage.setItem('cinderwatch.run', JSON.stringify({ v: 1, level: 2, boardSeed: 321, boardIndex: 2, biomeStart: 1, press: 1.2, run: 2, cleared: 9, used: false })); 1`

interface Field {
  level: number
  land: string
  road: string
  press: number
  run: number
  cleared: number
}
interface Continued extends Field {
  spent: boolean
  title: boolean
  banner?: string
  manual: boolean
  k: number
  monsters: number
  towers: number
  restart: boolean
  advance: boolean
}

function driver(page: Page, base: string) {
  const ev = async <T = unknown>(e: string) => {
    const r = await page.send('Runtime.evaluate', {
      expression: e,
      returnByValue: true,
      awaitPromise: true,
    })
    if (r.result!.exceptionDetails)
      throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
    return r.result!.result.value as T
  }
  const ready = async () => {
    for (let i = 0; i < 120; i++) {
      await sleep(250)
      try {
        if (
          await ev(
            `!window.__old && !!(window.__cw && __cw.G.B) && !document.getElementById('load')`,
          )
        )
          return
      } catch (e) {
        if (page.closed) throw e
      }
    }
    throw new Error('the game did not load')
  }
  // `tail` differs in its query each time, because a change of hash alone does not reload.
  const open = async (tail: string) => {
    await ev('window.__old = 1')
    await page.send('Page.navigate', { url: base + tail })
    await ready()
  }
  const reload = async () => {
    await ev('window.__old = 1')
    await page.send('Page.reload')
    await ready()
  }
  const enter = async () => {
    const o = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...o })
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...o })
    await sleep(600)
  }
  const arrow = async () => {
    const o = { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 }
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...o })
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...o })
  }
  return { ev, open, reload, enter, arrow }
}
type Driver = ReturnType<typeof driver>

// Battlefield 2 with the player in command is saved; START on the cleared screen keeps the save.
async function reach(d: Driver): Promise<Field | null> {
  ck((await d.ev('__cw.screen.kind')) === 'start', 'no start screen on a plain page')
  ck((await d.ev('__cw.savedRun()')) === null, 'a new profile has a save')
  await d.enter()
  await d.ev(
    '__cw.UI.setManual(true); __cw.G.run = 3; __cw.G.press = 1.4; __cw.score.cleared = 5; __cw.G.nextIn = 99; __cw.score.open = false',
  )
  const saved = await d.ev<Field | null>(NEXT)
  ck(saved && saved.level === 1 && saved.cleared === 5, 'battlefield 2 was not reached')
  ck(await d.ev('!!__cw.savedRun()'), 'battlefield 2 was not saved')
  await d.ev(
    `(() => { ${UNTIL}; __cw.setPhase('clear'); until(() => __cw.screen.kind === 'cleared') })()`,
  )
  // Focus a reward card, pick it, then press START.
  for (let i = 0; i < 3; i++) await d.enter()
  ck(await d.ev('__cw.screen.kind !== "cleared"'), 'START did not take on the cleared screen')
  ck(await d.ev('!!__cw.savedRun()'), 'Start on the cleared screen deleted the save')
  return saved
}

async function continueOnce(d: Driver, saved: Field | null) {
  await d.reload()
  ck((await d.ev<{ level: number } | null>('__cw.savedRun()'))?.level === 1, 'no save after reload')
  const got = await d.ev<Continued | null>(CONTINUE)
  ck(got, 'continueSaved did not reach play')
  if (got && saved) {
    for (const key of ['level', 'land', 'road', 'press', 'run', 'cleared'] as const)
      ck(got[key] === saved[key], 'continued ' + key + ' differs')
    ck(got.spent, 'the save was not used up before play')
    ck(!got.title, 'the title card shows after Continue')
    ck(got.banner === got.land, 'the saved land was not announced')
    ck(got.manual, 'the player is not in command')
    ck(got.k === 0 && got.towers === 0, 'wave or towers left from the backdrop')
    ck(got.monsters === 5, 'expected 5 monsters, got ' + got.monsters)
    ck(!got.restart && !got.advance, 'restart or advance left set')
  }
  await sleep(600)
  ck((await d.ev('__cw.screen.kind')) === 'none', 'the start screen stayed up')
  ck(await d.ev(`!!${RAW}`), 'Continue deleted the save')
  await d.reload()
  ck((await d.ev('__cw.savedRun()')) === null, 'a continued save is still usable')
  ck((await d.ev('__cw.continueSaved()')) === false, 'a second Continue worked')
  ck((await d.ev('__cw.screen.kind')) === 'start', 'a refused Continue closed the start screen')
}

async function deletes(d: Driver) {
  await d.ev(PLANT)
  await d.reload()
  ck(await d.ev('!!__cw.savedRun()'), 'a planted save is not offered')
  // Focus starts on CONTINUE, so an arrow moves it to START.
  await d.arrow()
  await d.enter()
  ck((await d.ev(RAW)) === null, 'Start kept the save')
  ck((await d.ev('__cw.continueSaved()')) === false, 'Continue worked after Start')

  await d.ev('__cw.UI.setManual(false)')
  ck(await d.ev(NEXT), 'the AI run did not reach battlefield 2')
  ck((await d.ev(RAW)) === null, 'an AI-only run was saved')

  await d.ev(PLANT)
  await d.reload()
  ck(await d.ev(CONTINUE), 'the planted save did not continue')
  ck(await d.ev(`!!${RAW}`), 'no save before the defeat')
  await d.ev(`__cw.setPhase('defeat')`)
  ck((await d.ev(RAW)) === null, 'defeat kept the save')
}

// The five lands, in the order of BIOMES in src/biome.ts.
// Moves the planted save to the land after the backdrop's, continues it, and collects each land and number the wave plate draws.
const PLATE = `(() => { const lands = ['Ashen Pass', 'Frostfall', 'Mirefen', 'Emberscar', 'Duskmesa'], back = __cw.G.B.bio.name, next = (lands.indexOf(back) + 1) % 5, s = JSON.parse(${RAW}); s.biomeStart = (next + 5 - (s.boardIndex % 5)) % 5; localStorage.setItem('cinderwatch.run', JSON.stringify(s)); if (!__cw.continueSaved()) return null; const pairs = new Set(); for (let i = 0; i < 900 && __cw.G.phase !== 'play'; i++) { const seen = []; __cw.REC.on = { text: (x) => seen.push(String(x)) }; __cw.tick(1 / 30, false); __cw.REC.on = null; const m = seen.map((x) => /^Battlefield (\\d+) · Wave/.exec(x)).find(Boolean); if (m) pairs.add(__cw.G.B.bio.name + ' ' + m[1]) } return { back: back + ' 1', saved: lands[next] + ' ' + (s.level + 1), pairs: [...pairs] } })()`

async function plate(d: Driver) {
  await d.ev(PLANT)
  await d.reload()
  const got = await d.ev<{ back: string; saved: string; pairs: string[] } | null>(PLATE)
  ck(got?.pairs.includes(got.saved), 'the wave plate never showed the saved battlefield')
  const wrong = got?.pairs.filter((p) => p !== got.back && p !== got.saved)
  ck(!wrong?.length, 'the wave plate showed ' + wrong?.join(', '))
}

async function flags(d: Driver) {
  for (const hash of ['seed=4', 'level=2']) {
    await d.ev(PLANT)
    const before = await d.ev(RAW)
    await d.open('?' + hash + '#' + hash)
    ck((await d.ev('__cw.savedRun()')) === null, hash + ': a save is offered')
    ck((await d.ev('__cw.continueSaved()')) === false, hash + ': Continue worked')
    await d.enter()
    await d.ev('__cw.UI.setManual(true)')
    ck(await d.ev(NEXT), hash + ': next battlefield not reached')
    await d.ev(`__cw.setPhase('defeat')`)
    ck((await d.ev(RAW)) === before, hash + ': the save changed')
  }
  await d.ev(PLANT)
  await d.open('?challenge#vs=ABC-12')
  ck(await d.ev('!!__cw.savedRun()'), 'a challenge link does not offer the save')
}

let srv: Served | undefined
let page: Page | undefined
try {
  srv = await servePage()
  page = await launchChrome({
    flags: GL.concat(['--window-size=1440,900', '--force-device-scale-factor=1']),
  })
  await page.send('Runtime.enable')
  await page.send('Page.enable')
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: OFFLINE })
  const d = driver(page, srv.url)
  await d.open('')
  await continueOnce(d, await reach(d))
  await deletes(d)
  await plate(d)
  await flags(d)
} catch (e) {
  fails.push(e instanceof Error ? e.message : String(e))
} finally {
  await page?.close()
  await srv?.close()
}
console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
if (fails.length) process.exitCode = 1
