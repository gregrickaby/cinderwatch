// Frame comparison: proves that src/ in the working tree draws the same game as a base git ref, to the pixel.
// Usage: node tools/compare-frames.ts [scene ...]   (prints `ok`, or one line per differing moment or failing scene)
// BASE=<ref> picks the base (default origin/main). It is served from a temporary git worktree, and its frames and digests
// are cached under os.tmpdir() by the ref's commit, this file's hash and the browser, so later runs only draw the working tree.
// Math.random, the clocks, audio and the leaderboard fetch are replaced in the page, so the limit is 0 differing pixels.
// A state digest (run, monsters, towers, projectiles, renderer counts) is compared too. JOBS sets how many Chromes run at once (default 4).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { inflateSync } from 'node:zlib'
import { createServer } from 'vite'
import { chromePath, launchChrome } from './chrome.ts'
import type { Served } from './serve.ts'

const ROOT = path.dirname(import.meta.dirname)
const HOME = path.join(os.tmpdir(), 'cinderwatch-frames')
const JOBS = Math.max(1, Number(process.env.JOBS) || 4)
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const SCENE_MS = 120000
const VIEWS = {
  desk: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  touch: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
  sideways: { width: 844, height: 390, deviceScaleFactor: 2, mobile: true },
}
type View = keyof typeof VIEWS

interface Scene {
  name: string
  view: View
  hash: string
  /** Each step runs in the page and returns null, or what is wrong. A frame and a digest are taken after it. */
  moments: [string, string][]
}

// Runs before the game. Time moves only when __sc.tick is called, so blinking and flames repeat from run to run.
const PRELUDE = `(() => {
  let clock = 1000, seed = 0x9e3779b9
  const EPOCH = Date.UTC(2026, 0, 1)
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const RealDate = Date
  window.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [EPOCH + clock])) }
    static now() { return EPOCH + clock }
  }
  performance.now = () => clock
  window.AudioContext = window.webkitAudioContext = window.OfflineAudioContext = undefined
  localStorage.clear()
  const names = ['MAR', 'JOY', 'TEO', 'LIV', 'NAX', 'DEV', 'IRA', 'OLE', 'PIA', 'ZED']
  const board = names.map((name, i) => ({ name, wave: [45, 38, 33, 29, 24, 21, 17, 14, 11, 8][i] }))
  window.fetch = async (u, o) => {
    if (!String(u).endsWith('/scores')) throw new Error('fetch blocked: ' + u)
    const scores = o && o.method === 'POST' ? [...board, JSON.parse(o.body)].sort((a, b) => b.wave - a.wave).slice(0, 10) : board
    return new Response(JSON.stringify({ scores }), { status: 200 })
  }
  const sc = (window.__sc = {
    tick(n, dt = 1 / 30) {
      for (let i = 0; i < n; i++) { clock += dt * 1000; __cw.tick(dt, false) }
    },
    until(cond, max = 6000) {
      for (let i = 0; i < max; i++) { if (cond()) return true; sc.tick(1) }
      return !!cond()
    },
    async wait(cond) {
      for (let i = 0; i < 500 && !cond(); i++) await new Promise((r) => setTimeout(r, 0))
      return !!cond()
    },
    pointer(type, x, y) {
      const d = __cw.R.dpr || 1, touch = matchMedia('(pointer: coarse)').matches
      window.dispatchEvent(new PointerEvent(type, { clientX: x / d, clientY: y / d, pointerId: 1, pointerType: touch ? 'touch' : 'mouse', isPrimary: true, button: 0, cancelable: true }))
    },
    tap(x, y) { sc.pointer('pointerdown', x, y); sc.pointer('pointerup', x, y) },
    click(id) {
      sc.tick(1)
      const r = __cw.UI.hud.find((q) => q.id === id)
      if (!r) return 'no HUD button ' + id
      sc.tap(r.x + r.w / 2, r.y + r.h / 2)
      return null
    },
    openPad(want) {
      for (const pad of __cw.G.B.pads) {
        if (!want(pad)) continue
        __cw.UI.closeMenu()
        sc.tick(1)
        const p = __cw.UI.proj(pad.x, pad.y, pad.z)
        sc.tap(p.x, p.y)
        sc.tick(12)
        if (__cw.UI.menu && __cw.UI.menu.pad === pad && __cw.UI.btns.length) return null
      }
      return 'no tower menu opened'
    },
    noTips() { __cw.UI.tips.length = 0; __cw.UI.tip = null },
    live() { return __cw.G.mons.filter((m) => !m.dead) },
    boss() { return __cw.G.mons.find((m) => m.def.boss && !m.dead && m.vis) },
    frame() { __cw.tick(0.0001, true) },
    texts() {
      const out = []
      __cw.REC.on = { text: (str) => out.push(str) }
      __cw.tick(0.0001, false)
      __cw.REC.on = null
      return out
    },
    digest() {
      const G = __cw.G, R = __cw.R, geo = new Set()
      let objects = 0, visible = 0
      R.scene.traverse((o) => { objects++; if (o.visible) visible++; if (o.geometry) geo.add(o.geometry) })
      return {
        phase: G.phase, level: G.level, k: G.k, t: G.t, gold: G.gold, lives: G.lives, slain: G.slain,
        screen: __cw.screen.kind, lb: __cw.UI.lbState(),
        cam: [__cw.CAM.x, __cw.CAM.y, __cw.CAM.z, __cw.CAM.zoom],
        mons: G.mons.map((m) => [m.type, m.x, m.y, m.z, m.hp, m.dead]),
        men: G.men.map((f) => [f.x, f.y, f.z, f.dead]),
        arrows: G.arrows.map((a) => [a.x, a.y, a.z]),
        shells: G.shells.map((s) => [s.x, s.y, s.z]),
        stuck: G.stuck.map((s) => [s.x, s.y, s.z]),
        towers: G.towers.map((t) => [t.kind, t.lvl, t.path || '', t.x, t.z, t.alive]),
        scene: { objects, visible, geometries: geo.size },
        renderer: { calls: R.renderer.info.render.calls, triangles: R.renderer.info.render.triangles, geometries: R.renderer.info.memory.geometries, textures: R.renderer.info.memory.textures },
      }
    },
  })
})()`

const need = (cond: string, why: string) => `return (${cond}) ? null : ${why}`
const LANDS = ['ashen', 'frost', 'fen', 'ember', 'dunes']
const state = `JSON.stringify([__cw.G.phase, __cw.G.mons.length])`

function battle(land: string, i: number, view: View): Scene {
  const inPlay = (n: number) =>
    need(`__cw.G.phase === 'play' && __sc.live().length >= ${n}`, `'no fight ' + ${state}`)
  return {
    name: `battle-${land}-${view}`,
    view,
    hash: `seed=${10 + i}&biome=${land}&level=${i}&k=4&ff=60`,
    moments: [
      [
        'fight',
        `__sc.until(() => __cw.G.phase === 'play' && __sc.live().length >= 6); __sc.noTips(); __sc.tick(2); ${inPlay(6)}`,
      ],
      ['later', `__sc.tick(20); __sc.noTips(); ${inPlay(3)}`],
      [
        'dying',
        `const live = __sc.live(), n = __cw.G.slain
         for (const m of live.slice(0, Math.ceil(live.length / 2))) __cw.hitMonster(m, 1e9, 'blast', 0, 0, null)
         __sc.tick(3); ${need('__cw.G.slain > n', `'nothing died'`)}`,
      ],
      ['after', `__sc.tick(20); __sc.noTips(); ${need(`__cw.G.phase === 'play'`, state)}`],
    ],
  }
}

const BUILD_ALL = `__cw.UI.setManual(true); __cw.G.lives = __cw.G.maxLives = 999
  const want = []
  for (const kind of __cw.TOWER_KINDS) for (const pi of [0, 1]) want.push([kind, pi])
  if (__cw.G.B.pads.length < want.length) return 'too few pads'
  want.forEach(([kind, pi], i) => __cw.build(i, kind, 3, pi))
  for (const [i, [kind, pi]] of want.entries()) {
    const t = __cw.G.B.pads[i].tower
    if (!t || t.lvl !== 3 || t.path !== __cw.TOWER_PATHS[kind][pi].key) return 'tower ' + kind + ' path ' + pi + ' was not built'
  }`

function towers(view: View): Scene {
  const check = need(
    `__cw.G.phase === 'play' && __cw.G.towers.length === 8`,
    `'towers gone ' + ${state}`,
  )
  return {
    name: `towers-${view}`,
    view,
    hash: 'seed=7&level=2',
    moments: [
      ['built', `${BUILD_ALL}; __sc.noTips(); __sc.tick(2); ${check}`],
      [
        'firing',
        `__sc.until(() => __sc.live().length >= 4 && __cw.G.arrows.length > 0); __sc.noTips(); ${need('__cw.G.arrows.length > 0', `'no projectiles'`)}`,
      ],
      ['later', `__sc.tick(9); ${check}`],
      ['more', `__sc.tick(40); __sc.noTips(); ${check}`],
    ],
  }
}

function boss(land: string, i: number, view: View): Scene {
  const onField = need(
    `__cw.G.phase === 'play' && __sc.boss() && __cw.G.arrows.length > 0`,
    `'no boss under fire ' + ${state}`,
  )
  const again = `__sc.tick(6); __sc.until(() => __sc.boss() && __cw.G.arrows.length > 0, 900); __sc.noTips(); ${onField}`
  return {
    name: `boss-${land}-${view}`,
    view,
    hash: `seed=${20 + i}&biome=${land}&level=${i}&k=3`,
    moments: [
      [
        'arrives',
        `${BUILD_ALL}
         const G = __cw.G
         G.mons.length = 0; G.queue.length = 0; G.spawning = false; G.bossWave = false; G.k = 5; G.nextIn = 0.1
         __sc.until(() => __sc.boss(), 3000)
         if (!__sc.boss()) return 'no boss on the field'
         __sc.boss().maxHp = 1e9; __sc.boss().hp = 7e8
         __sc.until(() => __sc.boss() && G.arrows.length > 0, 3000); __sc.noTips(); ${onField}`,
      ],
      ['fight', again],
      ['deeper', `__sc.tick(90); ${again}`],
      [
        'dying',
        `for (const m of __sc.live().filter((m) => m.def.boss)) __cw.hitMonster(m, 1e10, 'blast', 0, 0, null); __sc.tick(20); ${need(`__sc.boss() && __sc.boss().dying > 0`, `'boss is not dying'`)}`,
      ],
      ['fallen', `__sc.tick(70); ${need('!__sc.boss()', `'boss lived'`)}`],
    ],
  }
}

function bestiary(view: View): Scene {
  const all = need(`__sc.live().length >= 20`, `'monsters missing ' + ${state}`)
  return {
    name: `bestiary-${view}`,
    view,
    hash: 'seed=8&level=1',
    moments: [
      [
        'walking',
        `__cw.UI.setManual(true); __cw.G.lives = __cw.G.maxLives = 999; __cw.G.queue.length = 0
         Object.keys(__cw.MON).forEach((type, i) => __cw.spawnMonster(type, { s: __cw.G.B.cave.s + 3 + i * 1.3, lat: ((i % 3) - 1) * 0.6 }))
         __sc.tick(12); __sc.noTips(); ${all}`,
      ],
      ['later', `__sc.tick(25); __sc.noTips(); ${all}`],
      [
        'dying',
        `for (const m of __sc.live()) __cw.hitMonster(m, 1e9, 'blast', 1, 0, null); __sc.tick(5); return null`,
      ],
      ['settling', `__sc.tick(30); return null`],
    ],
  }
}

const menuOpen = (cond: string) =>
  need(
    `__cw.UI.menu && __cw.UI.btns.length && (${cond})`,
    `'no menu open ' + !!(__cw.UI.menu && __cw.UI.menu.tower)`,
  )

function menus(view: View): Scene {
  const openNew = `__sc.noTips(); const bad = __sc.openPad((p) => !p.tower); if (bad) return bad`
  const openAt = (lvl: number) =>
    `__sc.noTips(); const bad = __sc.openPad((p) => p.tower && p.tower.lvl === ${lvl}); if (bad) return bad`
  return {
    name: `menus-${view}`,
    view,
    hash: 'seed=4&level=1',
    moments: [
      [
        'build',
        `__cw.UI.setManual(true); __cw.G.lives = __cw.G.maxLives = 999; __cw.build(0, 'archer', 0); __cw.build(1, 'spire', 2); __cw.G.gold = 5000; __sc.tick(60)
         ${openNew}; ${menuOpen('!__cw.UI.menu.tower')}`,
      ],
      [
        'build-preview',
        `__cw.UI.menu.sel = 'bombard'; __sc.tick(6); ${menuOpen('!__cw.UI.menu.tower')}`,
      ],
      ['upgrade', `${openAt(0)}; ${menuOpen('__cw.UI.menu.tower')}`],
      ['paths', `${openAt(2)}; ${menuOpen('__cw.UI.menu.tower')}`],
      [
        'path-preview',
        `__cw.UI.menu.pview = 1; __cw.UI.menu.psel = 1; __sc.tick(6); ${menuOpen('__cw.UI.menu.tower')}`,
      ],
    ],
  }
}

function hud(view: View): Scene {
  const label = view === 'desk' ? 'Reset view' : 'Follow the fight'
  // The armed tooltip follows a mouse pointer, so touch never draws it.
  const armed: [string, string][] = [
    [
      'armed',
      `__sc.pointer('pointermove', __cw.R.dw * 0.5, __cw.R.dh * 0.3); __sc.tick(2)
       window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' })); __sc.tick(2)
       ${need(`__sc.texts().some((t) => t.endsWith(': click a pad'))`, `'no armed tooltip, armed ' + __cw.UI.armed`)}`,
    ],
  ]
  return {
    name: `hud-${view}`,
    view,
    hash: 'seed=4&k=2&ff=30',
    moments: [
      [
        'tip',
        `__cw.UI.tip = { type: 'wolf', t: 1 }; __sc.tick(2); ${need('__cw.UI.tip', `'no tip'`)}`,
      ],
      [
        'paused',
        `const bad = __sc.click('pause'); if (bad) return bad; __sc.tick(1); ${need('__cw.G.paused', `'not paused'`)}`,
      ],
      [
        'command',
        `__cw.G.paused = false; __cw.UI.setManual(true); __cw.G.speed = 3; __cw.UI.banner('Wave banner', 4, true); __sc.tick(20)
         const r = __cw.UI.hud.find((q) => q.id === 'zin'); __sc.pointer('pointermove', r.x + r.w / 2, r.y + r.h / 2); __sc.tick(2); return null`,
      ],
      [
        'follow',
        `const bad = __sc.click('zin'); if (bad) return bad; __sc.tick(45)
         ${need(`__sc.texts().includes('${label}')`, `'no ${label} button'`)}`,
      ],
      ...(view === 'desk' ? armed : []),
    ],
  }
}

function start(view: View): Scene {
  const up = need(
    `__cw.screen.kind === 'start' && __cw.UI.hud.some((r) => r.id === 'start')`,
    `'no start screen ' + __cw.screen.kind`,
  )
  return {
    name: `start-${view}`,
    view,
    hash: 'seed=4&screens=1',
    moments: [
      ['first', `__sc.tick(2); ${up}`],
      ['later', `__sc.tick(47); ${up}`],
    ],
  }
}

function cleared(view: View): Scene {
  const up = need(
    `__cw.screen.kind === 'cleared' && __cw.G.phase === 'clear'`,
    `'no cleared screen ' + __cw.screen.kind`,
  )
  const inPhase = (p: string) => need(`__cw.G.phase === '${p}'`, `'not in ${p}: ' + __cw.G.phase`)
  return {
    name: `cleared-${view}`,
    view,
    // No cards, so these frames still match a base without them.
    hash: 'seed=5&level=1&k=3&ff=40&screens=1&rewards=none',
    moments: [
      [
        'screen',
        `__cw.screen.kind = 'none'; __sc.tick(30); __cw.setPhase('clear'); __sc.until(() => __cw.screen.kind === 'cleared', 600); __sc.tick(30); ${up}`,
      ],
      ['crumble', `__cw.screen.done = true; __sc.tick(30); ${inPhase('crumble')}`],
      ['rise', `__sc.until(() => __cw.G.phase === 'rise', 900); __sc.tick(45); ${inPhase('rise')}`],
      ['next', `__sc.until(() => __cw.G.phase === 'play', 900); __sc.tick(30); ${inPhase('play')}`],
    ],
  }
}

// The cleared screen with its three reward cards, before and after a pick.
function offer(view: View): Scene {
  const up = need(`__cw.screen.kind === 'cleared'`, `'no cleared screen ' + __cw.screen.kind`)
  return {
    name: `offer-${view}`,
    view,
    hash: cleared(view).hash.replace('&rewards=none', ''),
    moments: [
      ['cards', cleared(view).moments[0]![1]],
      [
        'picked',
        `__cw.UI.setManual(true); __cw.G.pick = __cw.G.offer?.[1] ?? null; __sc.tick(2); ${up}`,
      ],
    ],
  }
}

// The player's defeat with a score that makes the stub board. A base ref may have no `__cw.score`.
const LOSE = `__cw.UI.setManual(true)
         if (__cw.score) __cw.score.cleared = __cw.G.level * __cw.WPL + Math.max(1, __cw.G.k)
         __cw.G.lives = 0`

function over(view: View): Scene {
  const mode = (m: string) =>
    need(`__cw.UI.lbState().mode === '${m}'`, `'expected ${m}, got ' + __cw.UI.lbState().mode`)
  return {
    name: `over-${view}`,
    view,
    hash: 'seed=3&biome=ember&level=3&k=6&ff=75',
    moments: [
      ['entry', `${LOSE}; __sc.tick(101); ${mode('entry')}`],
      [
        'board',
        `for (const key of ['ArrowUp', 'ArrowRight', 'ArrowUp', 'ArrowUp']) window.dispatchEvent(new KeyboardEvent('keydown', { key }))
         const bad = __sc.click('lb-save'); if (bad) return bad
         await __sc.wait(() => __cw.UI.lbState().mode === 'board'); __sc.tick(60)
         if (!__cw.UI.lbState().shareButtons) return 'no share buttons'
         ${mode('board')}`,
      ],
    ],
  }
}

function share(view: View): Scene {
  const sharing = `__cw.UI.lbState().mode === 'share'`
  return {
    name: `share-${view}`,
    view,
    hash: over(view).hash,
    moments: [
      [
        'form',
        `${LOSE}; __sc.tick(101)
         let bad = __sc.click('lb-skip'); if (bad) return bad
         __sc.tick(60)
         bad = __sc.click('lb-share'); if (bad) return bad
         __sc.tick(30)
         ${need(sharing, `'expected share, got ' + __cw.UI.lbState().mode`)}`,
      ],
      [
        'rejected',
        `const press = (key, n) => { for (let i = 0; i < n; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key })) }
         press('ArrowRight', 1); press('ArrowDown', 8); press('ArrowRight', 1); press('ArrowDown', 8)
         const bad = __sc.click('lb-save'); if (bad) return bad
         __sc.tick(2)
         ${need(`${sharing} && __cw.UI.lbState().msg`, `'no error line for ' + __cw.UI.lbState().name`)}`,
      ],
    ],
  }
}

function leaderboard(view: View): Scene {
  return {
    name: `leaderboard-${view}`,
    view,
    hash: 'seed=3&biome=frost&level=1&k=3&ff=60',
    moments: [
      [
        'open',
        `await __sc.wait(() => __cw.UI.lbState().rows); __cw.UI.titleT = 1
         const bad = __sc.click('lb'); if (bad) return bad
         __cw.UI.titleT = 99; __sc.tick(30)
         const s = __cw.UI.lbState()
         ${need(`s.mode === 'board' && s.rows && s.rows.length === 10`, `'no leaderboard, mode ' + s.mode`)}`,
      ],
    ],
  }
}

const BOTH: View[] = ['desk', 'touch']
const SCENES: Scene[] = [
  ...BOTH.flatMap((v) => LANDS.map((land, i) => battle(land, i, v))),
  ...LANDS.map((land, i) => boss(land, i, 'desk')),
  boss('ashen', 0, 'touch'),
  ...BOTH.flatMap((v) =>
    [towers, bestiary, menus, hud, start, cleared, over, share, leaderboard].map((make) => make(v)),
  ),
  // A phone held sideways has its own start, cleared, initials form and table layouts.
  ...[start, cleared, over, share].map((make) => make('sideways')),
  ...(['desk', 'touch', 'sideways'] as const).map(offer),
]

/** Decodes the 8 bit RGB or RGBA, non-interlaced PNGs that Chrome writes. */
function decodePng(png: Buffer): { width: number; bpp: number; data: Buffer } {
  const width = png.readUInt32BE(16),
    height = png.readUInt32BE(20),
    bpp = png[25] === 6 ? 4 : 3
  if (png[24] !== 8 || (png[25] !== 2 && png[25] !== 6) || png[28] !== 0)
    throw new Error('unexpected PNG format')
  const idat: Buffer[] = []
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at))
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
      idat.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)))
  const raw = inflateSync(Buffer.concat(idat)),
    line = width * bpp,
    data = Buffer.alloc(line * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)]!
    for (let x = 0; x < line; x++) {
      const i = y * line + x,
        a = x >= bpp ? data[i - bpp]! : 0,
        b = y ? data[i - line]! : 0,
        c = y && x >= bpp ? data[i - line - bpp]! : 0
      data[i] = raw[y * (line + 1) + 1 + x]! + predict(filter, a, b, c)
    }
  }
  return { width, bpp, data }
}

function predict(filter: number, a: number, b: number, c: number) {
  if (filter === 1) return a
  if (filter === 2) return b
  if (filter === 3) return (a + b) >> 1
  if (filter !== 4) return 0
  const p = a + b - c,
    pa = Math.abs(p - a),
    pb = Math.abs(p - b),
    pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

function pixelDiff(a: Buffer, b: Buffer): { count: number; max: number } {
  const x = decodePng(a),
    y = decodePng(b)
  if (x.width !== y.width || x.bpp !== y.bpp || x.data.length !== y.data.length)
    return { count: Math.max(x.data.length / x.bpp, y.data.length / y.bpp), max: 255 }
  let count = 0,
    max = 0
  for (let i = 0; i < x.data.length; i += x.bpp) {
    let d = 0
    for (let c = 0; c < x.bpp; c++) d = Math.max(d, Math.abs(x.data[i + c]! - y.data[i + c]!))
    if (d) count++
    max = Math.max(max, d)
  }
  return { count, max }
}

async function serve(root: string, cache: string): Promise<Served> {
  // Each server has its own cache and no dependency pre-bundling, which could reload the page in the middle of a scene.
  const server = await createServer({
    root,
    cacheDir: cache,
    logLevel: 'silent',
    clearScreen: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } },
  })
  await server.listen()
  const addr = server.httpServer?.address() as AddressInfo
  return { url: `http://127.0.0.1:${addr.port}/`, close: () => server.close() }
}

interface Shot {
  moment: string
  png: Buffer
  digest: string
}

async function drive(url: string, scene: Scene): Promise<Shot[]> {
  const errors: string[] = []
  const view = VIEWS[scene.view]
  const page = await launchChrome({
    flags: GL.concat([
      `--window-size=${view.width},${view.height}`,
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ]),
    onEvent: (m) => {
      const p = m.params
      if (m.method === 'Runtime.exceptionThrown')
        errors.push(p!.exceptionDetails!.exception?.description || p!.exceptionDetails!.text)
      if (m.method === 'Runtime.consoleAPICalled' && p!.type === 'error')
        errors.push(p!.args!.map((a) => a.description || String(a.value)).join(' '))
    },
  })
  let slow = false
  const limit = setTimeout(() => {
    slow = true
    void page.close()
  }, SCENE_MS)
  const send = async (method: string, params: Record<string, unknown> = {}) => {
    const r = await page.send(method, params)
    if (r.error) throw new Error(method + ': ' + r.error.message)
    return r
  }
  const ev = async (expression: string) => {
    const r = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    const bad = r.result!.exceptionDetails
    if (bad) throw new Error((bad.exception?.description || bad.text).split('\n')[0])
    return r.result!.result.value
  }
  try {
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', view)
    if (view.mobile)
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: PRELUDE })
    const desk = scene.view === 'desk' ? 1 : 0
    await send('Page.navigate', { url: `${url}#manual=1&noscale=1&desk=${desk}&${scene.hash}` })
    const deadline = Date.now() + 30000
    while (!(await ev('!!(window.__cw && __cw.G.B)'))) {
      if (errors.length) throw new Error(errors[0])
      if (Date.now() > deadline) throw new Error('the game did not start')
      await new Promise((r) => setTimeout(r, 50))
    }
    const shots: Shot[] = []
    for (const [moment, step] of scene.moments) {
      const why = await ev(`(async () => { ${step} })()`)
      if (why) throw new Error(`${moment}: ${why}`)
      await ev('__sc.frame()')
      const digest = String(await ev('JSON.stringify(__sc.digest())'))
      const r = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
      shots.push({ moment, png: Buffer.from(r.result!.data, 'base64'), digest })
    }
    if (errors.length) throw new Error('page error: ' + errors[0])
    return shots
  } catch (e) {
    if (slow) throw new Error(`took over ${SCENE_MS / 1000} s`, { cause: e })
    throw e
  } finally {
    clearTimeout(limit)
    await page.close()
  }
}

/** A lost WebGL context reloads the page, which loses __sc's state, so a scene gets one more try. */
async function capture(url: string, scene: Scene): Promise<Shot[]> {
  try {
    return await drive(url, scene)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (!/__cw is not defined|context was destroyed|reading 'B'/.test(msg)) throw e
    return drive(url, scene)
  }
}

const oneLine = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(/\s*\n\s*/g, ' ').slice(0, 300)

async function pool<T>(items: T[], work: (item: T) => Promise<void>) {
  let next = 0
  await Promise.all(
    Array.from({ length: JOBS }, async () => {
      while (next < items.length) await work(items[next++]!)
    }),
  )
}

const git = (...args: string[]) =>
  execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()

/** The lockfile without the game's own version, which a release bumps. */
function dependencies(json: string) {
  const lock = JSON.parse(json) as {
    version?: string
    packages: Record<string, { version?: string }>
  }
  delete lock.version
  delete lock.packages['']?.version
  return JSON.stringify(lock)
}

let tree = ''
function removeTree() {
  if (!tree) return
  const dir = tree
  tree = ''
  try {
    fs.rmSync(path.join(dir, 'node_modules'), { force: true })
    git('worktree', 'remove', '--force', dir)
  } catch {}
  fs.rmSync(dir, { recursive: true, force: true })
  try {
    git('worktree', 'prune')
  } catch {}
}
let run = ''
/** Drops the worktree and the dev server caches. The run folder stays only if it holds differing frames. */
function cleanUp() {
  removeTree()
  if (!run) return
  for (const name of ['vite-base', 'vite-work'])
    fs.rmSync(path.join(run, name), { recursive: true, force: true })
  const diff = path.join(run, 'diff')
  if (!fs.existsSync(diff) || !fs.readdirSync(diff).length)
    fs.rmSync(run, { recursive: true, force: true })
  run = ''
}
process.on('exit', cleanUp)
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
] as const)
  process.on(signal, () => process.exit(code))

function addTree(sha: string) {
  tree = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-base-'))
  git('worktree', 'add', '--detach', tree, sha)
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tree, 'node_modules'))
  return tree
}

const frameFile = (dir: string, scene: Scene, moment: string) =>
  path.join(dir, `${scene.name}-${moment}.png`)
const digestFile = (dir: string, scene: Scene) => path.join(dir, `${scene.name}.json`)

/** The digest file is written last and by rename, so a scene that has one was captured in full. */
function store(dir: string, scene: Scene, shots: Shot[]) {
  for (const s of shots) fs.writeFileSync(frameFile(dir, scene, s.moment), s.png)
  const file = digestFile(dir, scene),
    part = `${file}.${process.pid}`
  fs.writeFileSync(part, JSON.stringify(shots.map((s) => [s.moment, s.digest])))
  fs.renameSync(part, file)
}

/** The temp cleaner can remove single files, so every frame has to be there too. */
const cached = (dir: string, scene: Scene) =>
  fs.existsSync(digestFile(dir, scene)) &&
  scene.moments.every(([moment]) => fs.existsSync(frameFile(dir, scene, moment)))

function firstChange(a: string, b: string) {
  const x = JSON.parse(a) as Record<string, unknown>,
    y = JSON.parse(b) as Record<string, unknown>
  const key = Object.keys({ ...x, ...y }).find(
    (k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]),
  )!
  const show = (v: unknown) => String(JSON.stringify(v)).slice(0, 80)
  return `${key} ${show(x[key])} -> ${show(y[key])}`
}

function compare(baseDir: string, diffDir: string, scene: Scene, shots: Shot[]): string[] {
  const base = new Map(
    JSON.parse(fs.readFileSync(digestFile(baseDir, scene), 'utf8')) as [string, string][],
  )
  const out: string[] = []
  for (const s of shots) {
    const before = fs.readFileSync(frameFile(baseDir, scene, s.moment))
    const digest = base.get(s.moment)!
    const d = before.equals(s.png) ? { count: 0, max: 0 } : pixelDiff(before, s.png)
    if (!d.count && digest === s.digest) continue
    const a = frameFile(diffDir, scene, s.moment + '-base'),
      b = frameFile(diffDir, scene, s.moment + '-new')
    fs.writeFileSync(a, before)
    fs.writeFileSync(b, s.png)
    const state = digest === s.digest ? '' : `, state differs: ${firstChange(digest, s.digest)}`
    out.push(
      `${scene.name}/${s.moment}: ${d.count} pixels differ, max channel difference ${d.max}${state} (${a} ${b})`,
    )
  }
  return out
}

async function main() {
  const wanted = process.argv.slice(2)
  const unknown = wanted.filter((n) => !SCENES.some((s) => s.name === n))
  if (unknown.length) {
    console.error(
      `Unknown scene: ${unknown.join(', ')}. Valid names: ${SCENES.map((s) => s.name).join(', ')}`,
    )
    return 2
  }
  const scenes = wanted.length ? SCENES.filter((s) => wanted.includes(s.name)) : SCENES
  const sha = git('rev-parse', '--verify', `${process.env.BASE || 'origin/main'}^{commit}`)
  const lock = fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')
  if (dependencies(git('show', `${sha}:package-lock.json`)) !== dependencies(lock)) {
    console.log(
      'the dependencies in package-lock.json differ from the base, and both sides use the installed packages, so this compare cannot judge dependency changes',
    )
    return 2
  }
  const chrome = chromePath()
  const self = createHash('sha256')
    .update(fs.readFileSync(import.meta.filename))
    .update(chrome)
    .update(execFileSync(chrome, ['--version']))
    .digest('hex')
  const baseDir = path.join(HOME, `${sha.slice(0, 12)}-${self.slice(0, 12)}`)
  fs.mkdirSync(baseDir, { recursive: true })
  run = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-run-'))
  const diffDir = path.join(run, 'diff')
  fs.mkdirSync(diffDir)
  const fails: string[] = []
  const servers: Served[] = []
  try {
    const missing = scenes.filter((s) => !cached(baseDir, s))
    if (missing.length) {
      const base = await serve(addTree(sha), path.join(run, 'vite-base'))
      servers.push(base)
      await pool(missing, async (scene) => {
        try {
          store(baseDir, scene, await capture(base.url, scene))
        } catch (e) {
          fails.push(`${scene.name}: base failed: ${oneLine(e)}`)
        }
      })
    }
    const work = await serve(ROOT, path.join(run, 'vite-work'))
    servers.push(work)
    await pool(scenes, async (scene) => {
      try {
        const shots = await capture(work.url, scene)
        if (cached(baseDir, scene)) fails.push(...compare(baseDir, diffDir, scene, shots))
        else fails.push(`${scene.name}: not compared, base frames missing`)
      } catch (e) {
        fails.push(`${scene.name}: ${oneLine(e)}`)
      }
    })
  } finally {
    for (const s of servers) await s.close()
    cleanUp()
  }
  console.log('%s', fails.length ? fails.sort().join('\n') : 'ok')
  return fails.length ? 1 : 0
}

process.exit(
  await main().catch((e) => {
    console.log('%s', oneLine(e))
    return 1
  }),
)
