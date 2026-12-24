import { MONSTER_ICONS, MONSTER_PAL } from './monster-icons'
import type { PxEntry, PxGlyph, PxOpts, PxRecorder } from './types'

export const REC: { on: PxRecorder | null } = { on: null }

export const LINE = 9,
  CAP = 7
const GAP = 1,
  CACHE_MAX = 500

const SRC: Record<string, string> = {
  '!': '#/#/#/#/#/./#',
  '"': '#.#/#.#',
  '#': '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.',
  $: '..#../.####/#.#../.###./..#.#/####./..#..',
  '%': '##.../##..#/...#./..#../.#.../#..##/...##',
  '&': '.##../#..#./#.#../.#.../#.#.#/#..#./.##.#',
  "'": '#/#',
  '(': '.#/#./#./#./#./#./.#',
  ')': '#./.#/.#/.#/.#/.#/#.',
  '*': '1:#.#/.#./#.#',
  '+': '2:.#./###/.#.',
  ',': '5:.#/.#/#.',
  '-': '3:###',
  '.': '6:#',
  '/': '..#/..#/.#./.#./.#./#../#..',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  1: '..#../.##../..#../..#../..#../..#../.###.',
  2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '.###./#...#/....#/..##./....#/#...#/.###.',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '..##./.#.../#..../####./#...#/#...#/.###.',
  7: '#####/....#/...#./..#../..#../..#../..#..',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/...#./.##..',
  ':': '2:#/././#',
  ';': '2:.#/../../.#/.#/#.',
  '<': '1:..#/.#./#../.#./..#',
  '=': '2:###/.../###',
  '>': '1:#../.#./..#/.#./#..',
  '?': '.###./#...#/....#/...#./..#../...../..#..',
  '@': '.###./#...#/#.###/#.#.#/#.###/#..../.###.',
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.###.',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '###/.#./.#./.#./.#./.#./###',
  J: '...#/...#/...#/...#/...#/#..#/.##.',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#.../#.../#.../#.../#.../#.../####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/#...#/##..#/#.#.#/#..##/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.###./#...#/#..../.###./....#/#...#/.###.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  '[': '##/#./#./#./#./#./##',
  '\\': '#../#../.#./.#./.#./..#/..#',
  ']': '##/.#/.#/.#/.#/.#/##',
  '^': '.#./#.#',
  _: '7:####',
  '`': '#./.#',
  a: '2:.###./....#/.####/#...#/.####',
  b: '#..../#..../####./#...#/#...#/#...#/####.',
  c: '2:.###/#.../#.../#.../.###',
  d: '....#/....#/.####/#...#/#...#/#...#/.####',
  e: '2:.###./#...#/#####/#..../.###.',
  f: '..##/.#../####/.#../.#../.#../.#..',
  g: '2:.####/#...#/#...#/#...#/.####/....#/.###.',
  h: '#..../#..../####./#...#/#...#/#...#/#...#',
  i: '#/./#/#/#/#/#',
  j: '..#/.../..#/..#/..#/..#/..#/..#/##.',
  k: '#.../#.../#..#/#.#./##../#.#./#..#',
  l: '#./#./#./#./#./#./.#',
  m: '2:####./#.#.#/#.#.#/#.#.#/#.#.#',
  n: '2:####./#...#/#...#/#...#/#...#',
  o: '2:.###./#...#/#...#/#...#/.###.',
  p: '2:####./#...#/#...#/#...#/####./#..../#....',
  q: '2:.####/#...#/#...#/#...#/.####/....#/....#',
  r: '2:#.##/##../#.../#.../#...',
  s: '2:.####/#..../.###./....#/####.',
  t: '1:.#../####/.#../.#../.#../..##',
  u: '2:#...#/#...#/#...#/#...#/.####',
  v: '2:#...#/#...#/#...#/.#.#./..#..',
  w: '2:#...#/#...#/#.#.#/#.#.#/.#.#.',
  x: '2:#...#/.#.#./..#../.#.#./#...#',
  y: '2:#...#/#...#/#...#/#...#/.####/....#/.###.',
  z: '2:#####/...#./..#../.#.../#####',
  '{': '..#/.#./.#./#../.#./.#./..#',
  '|': '#/#/#/#/#/#/#',
  '}': '#../.#./.#./..#/.#./.#./#..',
  '~': '2:.#.../#.#.#/...#.',
  '·': '3:#',
  '×': '3:#.#/.#./#.#',
  '←': '1:..#../.#.../#####/.#.../..#..',
  '→': '1:..#../...#./#####/...#./..#..',
  '↑': '..#../.###./#.#.#/..#../..#../..#../..#..',
  '↓': '..#../..#../..#../..#../#.#.#/.###./..#..',
  '–': '3:####',
  '…': '6:#.#.#',
}
const UNKNOWN_SRC = '1:####/#..#/#..#/#..#/#..#/####'

function parse(def: string): PxGlyph {
  let off = 0,
    s = def
  if (s.length > 1 && s[1] === ':' && s[0]! >= '0' && s[0]! <= '9') {
    off = +s[0]!
    s = s.slice(2)
  }
  const rows = s.split('/')
  let w = 0
  for (const r of rows) if (r.length > w) w = r.length
  const bits = new Uint8Array(LINE)
  for (let i = 0; i < rows.length && off + i < LINE; i++) {
    const r = rows[i]
    let b = 0
    for (let x = 0; x < r!.length; x++) if (r![x] === '#') b |= 1 << x
    bits[off + i] = b
  }
  return { w, bits }
}

const glyphs = new Map<string, PxGlyph>()
glyphs.set(' ', { w: 3, bits: new Uint8Array(LINE) })
for (const ch in SRC) glyphs.set(ch, parse(SRC[ch]!))
const UNKNOWN = parse(UNKNOWN_SRC)

export const width = (str: string, sc: number) => measure(str) * sc

/** The largest scale from sc down to 1 at which the text is no wider than max. */
export function fit(str: string, sc: number, max: number) {
  while (sc > 1 && width(str, sc) > max) sc--
  return sc
}

export function measure(str: string) {
  str = String(str)
  let w = 0,
    n = 0
  for (const ch of str) {
    w += (glyphs.get(ch) || UNKNOWN).w + GAP
    n++
  }
  return n ? w - GAP : 0
}

const cache = new Map<string, PxEntry>()
const DIRS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
]

function remember(key: string, entry: PxEntry) {
  cache.set(key, entry)
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!)
  return entry
}

function run(str: string, color: string, shadow: string, outline: string) {
  const key = 't\u0001' + str + '\u0001' + color + '\u0001' + shadow + '\u0001' + outline
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const gl: PxGlyph[] = []
  let w = 0
  for (const ch of str) {
    const g = glyphs.get(ch) || UNKNOWN
    gl.push(g)
    w += g.w + GAP
  }
  if (gl.length) w -= GAP
  const o = outline ? 1 : 0,
    sh = shadow ? 1 : 0
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, w + 2 * o + sh)
  cv.height = LINE + 2 * o + sh
  const c = cv.getContext('2d')!
  const paint = (dx: number, dy: number) => {
    let x = o + dx
    for (const g of gl) {
      for (let r = 0; r < LINE; r++) {
        let b = g.bits[r],
          cx = 0
        while (b) {
          if (b & 1) c.fillRect(x + cx, o + r + dy, 1, 1)
          b >>= 1
          cx++
        }
      }
      x += g.w + GAP
    }
  }
  if (shadow) {
    c.fillStyle = shadow
    paint(1, 1)
    if (outline) for (const d of DIRS) paint(d[0]! + 1, d[1]! + 1)
  }
  if (outline) {
    c.fillStyle = outline
    for (const d of DIRS) paint(d[0]!, d[1]!)
  }
  c.fillStyle = color
  paint(0, 0)
  return remember(key, { cv, w, o })
}

const NOOPT: PxOpts = {}

export function text(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  s: number,
  color?: string,
  opts?: PxOpts,
) {
  REC.on?.text?.(str, x, y)
  str = String(str)
  if (!str.length) return 0
  s = Math.max(1, Math.round(s || 1))
  const op = opts || NOOPT
  const e = run(str, color || '#ffffff', op.shadow || '', op.outline || '')
  const wpx = e.w! * s
  let dx = x
  if (op.align === 'c') dx = x - wpx / 2
  else if (op.align === 'r') dx = x - wpx
  dx = Math.round(dx)
  const dy = Math.round(y)
  const a = op.alpha === undefined ? 1 : op.alpha
  if (a <= 0) return wpx
  if (ctx.imageSmoothingEnabled) ctx.imageSmoothingEnabled = false
  const ga = ctx.globalAlpha
  if (a < 1) ctx.globalAlpha = ga * a
  ctx.drawImage(e.cv, dx - e.o! * s, dy - e.o! * s, e.cv.width * s, e.cv.height * s)
  if (a < 1) ctx.globalAlpha = ga
  return wpx
}

const PAL: Record<string, string> = {
  ...MONSTER_PAL,
  G: '#e8b04a',
  g: '#a8742a',
  Y: '#ffe2a0',
  B: '#e9dfc8',
  b: '#b9ad93',
  E: '#ff8a3c',
  e: '#c9481e',
  d: '#7a2a14',
  C: '#8fc7ff',
  c: '#4f86c6',
  S: '#9aa3b0',
  s: '#5b6472',
  k: '#353b49',
  W: '#8a6a48',
  w: '#5a4330',
  o: '#0b0d14',
}

const ICONS: Record<string, string[]> = {
  ...MONSTER_ICONS,
  coin: [
    '..oooo..',
    '.oYYGGo.',
    'oYGGGGgo',
    'oYGgGGgo',
    'oGGgGGgo',
    'oGGGGggo',
    '.oGgggo.',
    '..oooo..',
  ],
  flame: [
    '....o...',
    '...oEo..',
    '...oEEo.',
    '..oEEEo.',
    '.oEEYEEo',
    'oEEYYEEo',
    'oEYYYYEo',
    'oeEYYEeo',
    '.oeEEeo.',
    '..oooo..',
  ],
  flame2: [
    '........',
    '...o....',
    '..oEo...',
    '..oEEo..',
    '.oEEEEo.',
    'oEEYEEEo',
    'oEYYYYEo',
    'oeEYYEeo',
    '.oeEEeo.',
    '..oooo..',
  ],
  flame3: [
    '.....o..',
    '....oEo.',
    '...oEEo.',
    '..oEEEo.',
    '.oEEYEEo',
    'oEEYYEEo',
    'oEYYYYEo',
    'oeEYYEeo',
    '.oeEEeo.',
    '..oooo..',
  ],
  skull: [
    '..ooooo..',
    '.oBBBBBo.',
    'oBBBBBBBo',
    'oBooBooBo',
    'oBooBooBo',
    'oBBBoBBbo',
    '.oBBBBbo.',
    '.oBoBobo.',
    '..ooooo..',
  ],
  banner: [
    'S.......',
    'Wddddddd',
    'WeEEEEEe',
    'WeEEYEEe',
    'WeEYEYEe',
    'WeEEYEEe',
    'WeEEEEEe',
    'WeEe.eEe',
    'Wed...de',
    'W.......',
  ],
  hourglass: [
    'WWWWWWW',
    '.S...S.',
    '.SGGGS.',
    '..SGS..',
    '...S...',
    '..SGS..',
    '.S.G.S.',
    '.SGGGS.',
    'WWWWWWW',
  ],
  sound: [
    '...B......',
    '..BB...G..',
    'BBBB....G.',
    'BBBB.G..G.',
    'BBBB.G..G.',
    'BBBB....G.',
    '..bb...G..',
    '...b......',
  ],
  mute: [
    '...B......',
    '..BB......',
    'BBBB.e..e.',
    'BBBB..ee..',
    'BBBB..ee..',
    'BBBB.e..e.',
    '..bb......',
    '...b......',
  ],
  archer: [
    '...WW........',
    '...bWWW......',
    '...b..WW.....',
    '...b...WW....',
    '...b....W.E..',
    '...b....WEYE.',
    'bBSSSSSSSSYYE',
    '...b....WEYE.',
    '...b....W.E..',
    '...b...WW....',
    '...b..WW.....',
    '...bWWW......',
    '...WW........',
  ],
  bombard: [
    '.............',
    '...........S.',
    '.........Sso.',
    '.......SSSso.',
    '.E...SSSSsks.',
    '.e.SSSSsssk..',
    '.SSSSssss....',
    'sSSssssww....',
    'sssssooowww..',
    '.sswoWWWowww.',
    '...woWSWowww.',
    '....oWWWo....',
    '.....ooo.....',
  ],
  spire: [
    '.....C.......',
    '....CCc......',
    '....CCc....C.',
    '.....c....CC.',
    '.........CC..',
    '....sSk.CCCC.',
    '....sSk...Cc.',
    '....sCk..Cc..',
    '....sSk..c...',
    '...ssSkk.....',
    '...sSSSk.....',
    '..ssSSSkk....',
    '..sssskkk....',
  ],
  guard: [
    '..........oB.',
    '.sssssss.oBBo',
    '.sCCCCCCoBBo.',
    '.sCCCCCoBBo..',
    '.sCCccoBBo.s.',
    '.sCCcoBBocCs.',
    '.sCo.BBocCCs.',
    '.sGGoBocCCCs.',
    '..GGGocCCCs..',
    '.oGoGGoCCCs..',
    'oGo.sGocCs...',
    '.o...sscs....',
    '......ss.....',
  ],
  towerCost: [
    'S.S.S......',
    'SSSSs......',
    'sSSSs......',
    '.SSs.......',
    '.Sos..oooo.',
    '.Sos.oYYGGo',
    '.SSs.oYgGGo',
    '.SSs.oGgGgo',
    'SSSssoGGggo',
    'SSSSs.oooo.',
  ],
  upgradeCost: [
    '...Y.......',
    '..YEE......',
    '.YE.EE.....',
    'YE...Ee....',
    '...Y..oooo.',
    '..YEEoYYGGo',
    '.YE..oYgGGo',
    'YE...oGgGgo',
    '.....oGGggo',
    '......oooo.',
  ],
  damage: [
    '.........oo',
    '..E.....oBo',
    '.EYE...oBBo',
    '..E...oBBo.',
    '.....oBBo..',
    '.oo.oBBo...',
    '.oGoBBo....',
    '..oGGo.....',
    '.oWoGGo....',
    'oWo..oo....',
    'oo.........',
  ],
  range: [
    '...CCCCC...',
    '..C.....C..',
    '.C...c...C.',
    'C.........C',
    'C...sSs...C',
    'C.c.SYS.c.C',
    'C...sSs...C',
    'C.........C',
    '.C...c...C.',
    '..C.....C..',
    '...CCCCC...',
  ],
  speed: [
    '......B....',
    '......BB...',
    'E.eWWWWBBB.',
    '......BB...',
    '......B....',
    '........B..',
    '........BB.',
    '.E.eWWWWBBB',
    '........BB.',
    '........B..',
  ],
  startGold: [
    '...ooooo...',
    '...oWGWo...',
    '....oWo....',
    '...oWWWo...',
    '..oWWGWWo..',
    '.oWWGYGWWo.',
    'oWWWGGWWWwo',
    'oWWWWGGWWwo',
    'oWWWGYGWwwo',
    '.oWWWGWwwo.',
    '..ooooooo..',
  ],
  startLives: [
    '....o......',
    '...oEo..B..',
    '...oEEoBBB.',
    '..oEEEo.B..',
    '.oEEYEEo...',
    'oEEYYEEo...',
    'oEYYYYEo...',
    '.oEYYEo....',
    'SSSSSSSSs..',
    '.sSSSSss...',
    '...Ss......',
  ],
  bounty: [
    '..ooooo....',
    '.oBBBBBo...',
    'oBBBBBBBo..',
    'oBooBooBo..',
    'oBooBooBo..',
    'oBBBo.oooo.',
    '.oBBBoYYGGo',
    '.oBoBoYgGGo',
    '..ooooGgGgo',
    '.....oGGggo',
    '......oooo.',
  ],
  chevDim: ['...o...', '..oGo..', '.oGogo.', 'oGo.ogo', '.o...o.'],
  chevLit: ['...o...', '..oYo..', '.oYoGo.', 'oYo.oGo', '.o...o.'],
  upgrade: [
    '....Y....',
    '...YGG...',
    '..YG.GG..',
    '.YG...GG.',
    '....G....',
    '...GGg...',
    '..GG.gg..',
    '.GG...gg.',
    '.........',
  ],
  sell: [
    '..ooooo..',
    '.oYYGGGo.',
    '.oYGgGGo.',
    '.oGGgGgo.',
    '.oGGGggo.',
    '..ooooo..',
    '..EEEEE..',
    '...EeE...',
    '....e....',
  ],
  helm: [
    '....E....',
    '..SSSSS..',
    '.SBSSSSs.',
    '.SSSSSSs.',
    '.SooSoos.',
    '.SS.S.ss.',
    '.SS.S.ss.',
    '..S...s..',
  ],
  hand: [
    '...oo....',
    '..oBBo...',
    '..oBBo...',
    '..oBBooo.',
    '..oBBbBbo',
    'ooBBBbBbo',
    'oBBBBBBBo',
    '.oBBBBbo.',
    '..ooooo..',
  ],
}

const iconMeta: Record<string, [number, number]> = {}
for (const name in ICONS) {
  const rows = ICONS[name]
  let w = 0
  for (const r of rows!) if (r.length > w) w = r.length
  iconMeta[name] = [w, rows!.length]
}

function iconCanvas(name: string) {
  const key = 'i\u0001' + name
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const rows = ICONS[name],
    m = iconMeta[name]
  const cv = document.createElement('canvas')
  cv.width = m![0]
  cv.height = m![1]
  const c = cv.getContext('2d')!
  for (let y = 0; y < rows!.length; y++) {
    const r = rows![y]
    for (let x = 0; x < r!.length; x++) {
      const col = PAL[r![x]!]
      if (col) {
        c.fillStyle = col
        c.fillRect(x, y, 1, 1)
      }
    }
  }
  return remember(key, { cv })
}

export function icon(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  s: number,
  alpha?: number,
) {
  REC.on?.icon?.(name, x, y)
  if (!ICONS[name]) return
  const a = alpha === undefined ? 1 : alpha
  if (a <= 0) return
  s = Math.max(1, Math.round(s || 1))
  const e = iconCanvas(name)
  if (ctx.imageSmoothingEnabled) ctx.imageSmoothingEnabled = false
  const ga = ctx.globalAlpha
  if (a < 1) ctx.globalAlpha = ga * a
  ctx.drawImage(e.cv, Math.round(x), Math.round(y), e.cv.width * s, e.cv.height * s)
  if (a < 1) ctx.globalAlpha = ga
}

export function iconSize(name: string) {
  const m = iconMeta[name]
  return m ? [m[0], m[1]] : [0, 0]
}

export const icons = Object.keys(ICONS)
export { PAL as palette }
