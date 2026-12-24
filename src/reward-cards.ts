// The cleared screen with its three reward cards: a row on a desktop or a sideways phone, a stack on an upright one.
import * as PX from './pixelfont'
import {
  SCREEN,
  cardState,
  cardText,
  hoverCard,
  pickCard,
  pressStart,
  type CardState,
  type Deck,
} from './screens'
import type { PxOpts } from './types'

/** The drawing tools of the other screens, in their units. */
export interface Kit {
  cx: number
  aw: number
  top0: number
  ah: number
  minU: number
  phone: boolean
  touch: boolean
  col: Record<
    'amber' | 'dim' | 'tx' | 'ember' | 'emberDark' | 'dark' | 'yel' | 'gold' | 'bd' | 'bdHi',
    string
  > &
    Record<'btn' | 'hot', string>
  click: () => void
  T: (str: string, x: number, y: number, sc: number, col: string, o?: PxOpts) => void
  fill: (x: number, y: number, w: number, h: number, col: string) => void
  icon: (name: string, x: number, y: number, sc: number, flip?: boolean) => void
  box: (x: number, y: number, w: number, h: number, bd: string, bg: string) => void
  mk: (id: string, x: number, y: number, w: number, h: number, fn: () => void) => boolean
  flames: (w: number, y: number, sc: number, gap: number, mid: number, anim: boolean) => void
  flameName: (i: number) => string
  titleSc: (strs: string[], cap: number, stack: boolean, gap: number, avail: number) => number
  titleFlames: (
    str: string,
    y: number,
    sc: number,
    block: number,
    stack: boolean,
    gap: number,
    mid: number,
  ) => void
}

export interface RewardInfo {
  name: string
  next: string
  /** Icon, long label, short label, value. */
  stats: [string, string, string, string][]
  ai: boolean
  left: number
  blocks: number
}

/** Height, gap below, and drawing of each part of a column. */
export interface RewardColumn {
  total: number
  parts: [number, number, (y: number) => void][]
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const mw = (str: string, sc: number) => PX.measure(str) * sc

function fit(str: string, sc: number, max: number) {
  while (sc > 1 && mw(str, sc) > max) sc--
  return sc
}

function centered(k: Kit, str: string, x: number, y: number, sc: number, col: string) {
  k.T(str, x, y, sc, col, { align: 'c' })
}

function beacon(k: Kit, str: string, mid: number, y: number, sc: number) {
  k.T(str, mid, y, sc, k.col.ember, { align: 'c', shadow: k.col.emberDark })
  k.flames(mw(str, sc), y - Math.round(1.5 * sc), sc, 12, mid, true)
}

function title(k: Kit, str: string, mid: number, y: number, sc: number) {
  k.T(str, mid, y, sc, k.col.yel, { align: 'c', shadow: k.col.gold })
}

function statIcon(k: Kit, name: string, x: number, y: number) {
  const [w, h] = PX.iconSize(name) as [number, number]
  k.icon(name, x + 9 - w, y + 9 - h, 2)
}

/** The battlefield totals on one line. */
function strip(k: Kit, d: RewardInfo, mid: number, y: number, room: number) {
  const width = (short: boolean) =>
    d.stats.map((s) => 26 + mw(s[short ? 2 : 1], 2) + 10 + mw(s[3], 2))
  const sum = (ws: number[]) => ws.reduce((a, b) => a + b, 0)
  const short = sum(width(false)) + 3 * 24 > room,
    ws = width(short),
    gap = Math.max(8, Math.min(36, Math.floor((room - sum(ws)) / 3)))
  let x = Math.round(mid - (sum(ws) + 3 * gap) / 2)
  d.stats.forEach((s, i) => {
    const label = s[short ? 2 : 1]
    statIcon(k, s[0], x, y)
    k.T(label, x + 26, y + 2, 2, k.col.tx)
    k.T(s[3], x + 36 + mw(label, 2), y + 2, 2, k.col.amber)
    x += ws[i]! + gap
  })
}

/** The totals two by two. */
function grid(k: Kit, d: RewardInfo, x: number, y: number, w: number) {
  const cw = (w - 20) / 2,
    long = d.stats.every((s) => 28 + mw(s[1], 2) + 8 + mw(s[3], 2) <= cw)
  d.stats.forEach((s, i) => {
    const sx = x + (i % 2) * (cw + 20),
      sy = y + (i >> 1) * 26,
      label = s[long ? 1 : 2]
    statIcon(k, s[0], sx, sy + 1)
    k.T(label, sx + 28, sy + 3, 2, k.col.tx)
    k.T(s[3], sx + cw, sy + 3, 2, k.col.amber, { align: 'r' })
    for (let dx = sx + 40 + mw(label, 2); dx < sx + cw - mw(s[3], 2) - 12; dx += 6)
      k.fill(dx, sy + 15, 2, 2, k.col.bd)
  })
}

function nextLine(k: Kit, d: RewardInfo, mid: number, y: number, room: number) {
  const str = 'NEXT: ' + d.next,
    sc = fit(str, 2, room - 26),
    x = Math.round(mid - (mw(str, sc) + 26) / 2)
  k.icon('banner', x, y - 3, 2)
  k.T(str, x + 26, y, sc, k.col.tx)
}

/** The AI's countdown, 30 tall. */
function countdown(k: Kit, d: RewardInfo, mid: number, y: number) {
  const str = 'AI PICKS IN ' + d.left,
    x = Math.round(mid - (mw(str, 2) + 26) / 2)
  k.icon('helm', x, y - 1, 2)
  k.T(str, x + 26, y, 2, k.col.amber)
  for (let i = 0; i < 10; i++) {
    const bx = Math.round(mid - 88 + i * 18)
    if (i < d.blocks) k.fill(bx, y + 22, 14, 8, k.col.amber)
    else k.fill(bx, y + 28, 14, 2, k.col.bd)
  }
}

/** The line above START, 30 tall. */
function prompt(
  k: Kit,
  d: RewardInfo,
  picked: boolean,
  mid: number,
  y: number,
  sc: number,
  room: number,
) {
  if (d.ai) return countdown(k, d, mid, y)
  const cy = y + Math.round((30 - 7 * sc) / 2)
  if (picked)
    beacon(k, 'LIGHT THE NEXT BEACON', mid, cy, fit('LIGHT THE NEXT BEACON', sc, room - 60))
  else centered(k, 'PICK A REWARD TO START', mid, y + 8, 2, k.col.tx)
}

function startButton(k: Kit, deck: Deck, r: Rect, sc: number) {
  const on = !!deck.run.pick,
    focused = deck.focus === deck.run.offer.length
  const over = k.mk('start', r.x, r.y, r.w, r.h, () => {
    if (pressStart(SCREEN)) k.click()
  })
  hoverCard(deck, deck.run.offer.length, over)
  if (on) k.box(r.x - 6, r.y - 6, r.w + 12, r.h + 12, k.col.yel, k.col.dark)
  else if (focused) k.box(r.x - 4, r.y - 4, r.w + 8, r.h + 8, k.col.bdHi, k.col.dark)
  k.box(r.x, r.y, r.w, r.h, on ? k.col.yel : k.col.bd, on ? k.col.yel : k.col.btn)
  centered(k, 'START', r.x + r.w / 2, r.y + (r.h - 7 * sc) / 2, sc, on ? k.col.dark : k.col.dim)
}

interface Ink {
  /** The amount. */
  a: string
  /** The name and what is owned. */
  n: string
}

interface Card {
  state: CardState
  key: string
  name: [string, string]
  amount: string
  stack: string
  ink: Ink
}

function ink(k: Kit, state: CardState): Ink {
  if (state === 'pick') return { a: k.col.dark, n: k.col.dark }
  if (state === 'off') return { a: k.col.dim, n: k.col.dim }
  return { a: k.col.amber, n: k.col.tx }
}

function frame(k: Kit, state: CardState, r: Rect) {
  const lit = state === 'focus' || state === 'pick',
    bd = lit ? k.col.yel : state === 'off' ? k.col.bd : '#8a6a3a',
    bg = state === 'pick' ? k.col.amber : state === 'focus' ? k.col.hot : k.col.btn
  k.box(r.x, r.y, r.w, r.h, bd, bg)
  if (lit) k.box(r.x + 2, r.y + 2, r.w - 4, r.h - 4, bd, bg)
}

function socket(k: Kit, name: string, x: number, y: number, size: number, sc: number) {
  const [w, h] = PX.iconSize(name) as [number, number]
  k.box(x, y, size, size, k.col.bd, k.col.dark)
  k.icon(name, x + (size - w * sc) / 2, y + (size - h * sc) / 2, sc)
}

/** Frames a card, takes its presses and gives what it says. `pointerSc` sizes the focus pointer. */
function card(k: Kit, deck: Deck, i: number, r: Rect, pointerSc: number): Card {
  const key = deck.run.offer[i]!,
    over = k.mk('reward-' + i, r.x, r.y, r.w, r.h, () => {
      if (pickCard(SCREEN, i, k.touch)) k.click()
    })
  hoverCard(deck, i, over)
  const state = cardState(deck, i)
  frame(k, state, r)
  if (deck.focus === i)
    k.icon('chevLit', r.x + r.w / 2 - 3.5 * pointerSc, r.y - 6 * pointerSc - 1, pointerSc, true)
  const text = cardText(key, deck.run.rewards[key], state === 'pick')
  return { state, key, ...text, ink: ink(k, state) }
}

interface DeskSize {
  h: number
  socket: number
  ss: number
  sy: number
  am: number
  as: number
  n1: number
  n2: number
  st: number
}

const DESK: DeskSize[] = [
  { h: 280, socket: 90, ss: 6, sy: 20, am: 124, as: 5, n1: 174, n2: 202, st: 244 },
  { h: 250, socket: 80, ss: 5, sy: 14, am: 104, as: 5, n1: 150, n2: 176, st: 218 },
  { h: 220, socket: 66, ss: 5, sy: 10, am: 86, as: 4, n1: 124, n2: 148, st: 186 },
]

function deskCard(k: Kit, deck: Deck, i: number, r: Rect, s: DeskSize) {
  const c = card(k, deck, i, r, 3),
    mid = r.x + r.w / 2,
    sx = mid - s.socket / 2
  socket(k, c.key, sx, r.y + s.sy, s.socket, s.ss)
  if (c.state === 'pick') {
    const fs = r.w < 250 ? 2 : 4,
      off = s.socket / 2 + 12
    k.icon(k.flameName(0), mid - off - 8 * fs, r.y + s.sy + 25, fs)
    k.icon(k.flameName(1), mid + off, r.y + s.sy + 25, fs)
  }
  centered(k, c.amount, mid, r.y + s.am, s.as, c.ink.a)
  centered(k, c.name[0], mid, r.y + s.n1, fit(c.name[0], 3, r.w - 16), c.ink.n)
  centered(k, c.name[1], mid, r.y + s.n2, fit(c.name[1], 3, r.w - 16), c.ink.n)
  const line = c.state === 'pick' ? 'PICKED · ' + c.stack : c.stack
  centered(k, line, mid, r.y + s.st, fit(line, 2, r.w - 12), c.ink.n)
}

interface PortSize {
  h: number
  socket: number
  ss: number
  sx: number
  sy: number
  tx: number
  name: number
  am: number
  st: number
}

const PORT: PortSize[] = [
  { h: 106, socket: 76, ss: 5, sx: 14, sy: 15, tx: 104, name: 16, am: 40, st: 78 },
  { h: 96, socket: 68, ss: 5, sx: 12, sy: 14, tx: 92, name: 12, am: 34, st: 72 },
  { h: 84, socket: 60, ss: 4, sx: 10, sy: 12, tx: 80, name: 10, am: 30, st: 62 },
]

function portCard(k: Kit, deck: Deck, i: number, r: Rect, s: PortSize) {
  const c = card(k, deck, i, r, 2),
    x = r.x + s.tx,
    name = c.name.join(' ')
  socket(k, c.key, r.x + s.sx, r.y + s.sy, s.socket, s.ss)
  k.T(name, x, r.y + s.name, fit(name, 2, r.w - s.tx - 8), c.ink.n)
  k.T(c.amount, x, r.y + s.am, 4, c.ink.a)
  k.T(c.stack, x, r.y + s.st, 2, c.ink.n)
  if (c.state !== 'pick') return
  k.T('PICKED', r.x + r.w - 40, r.y + s.am + 8, 2, k.col.dark, { align: 'r' })
  k.icon(k.flameName(0), r.x + r.w - 32, r.y + s.am + 5, 2)
}

/** A card of the sideways phone row, with its name on two lines. */
function landCard(k: Kit, deck: Deck, i: number, r: Rect) {
  const c = card(k, deck, i, r, 2),
    short = r.h < 156,
    size = short ? 58 : 66,
    x = r.x + size + 28,
    picked = c.state === 'pick',
    as = fit(c.amount, 4, r.w - size - 36),
    ny = r.y + (short ? 76 : 88)
  socket(k, c.key, r.x + 14, r.y + 14, size, short ? 4 : 5)
  k.T(c.amount, x, r.y + (picked ? 18 : 33), as, c.ink.a)
  if (picked) {
    k.T('PICKED', x, r.y + 54, 2, k.col.dark)
    if (r.x + r.w - x >= 98) k.icon(k.flameName(0), x + 76, r.y + 48, 2)
  }
  c.name.forEach((n, j) => k.T(n, r.x + 14, ny + j * 18, fit(n, 2, r.w - 22), c.ink.n))
  k.T(c.stack, r.x + 14, r.y + (short ? 116 : 130), fit(c.stack, 2, r.w - 18), c.ink.n)
}

/** The cards screen on a short, wide window: START sits right of the prompt. */
export function drawRewardsWide(k: Kit, deck: Deck, d: RewardInfo) {
  const w = Math.min(718, k.aw - 24),
    gl = Math.round(k.cx - w / 2),
    mid = gl + w / 2,
    short = k.ah < 340,
    cardH = short ? 136 : 156,
    total = cardH + 174,
    y = Math.round(k.top0 + Math.max(4, (k.ah - total) * 0.45)),
    head = 'BATTLEFIELD CLEARED',
    headW = mw(head, 3) + 52,
    nameSc = fit(d.name, 2, w - headW - 16),
    bw = Math.min(200, Math.round(w * 0.27)),
    bh = Math.max(48, k.minU),
    gap = 12,
    cw = Math.floor((w - 2 * gap) / 3),
    left = gl + (w - bw - 18) / 2,
    by = y + cardH + 120
  title(k, head, gl + headW / 2, y, 3)
  k.titleFlames(head, y, 3, 21, false, 10, gl + headW / 2)
  k.T(d.name, gl + w, y + 4, nameSc, k.col.amber, { align: 'r' })
  strip(k, d, mid, y + 32, w)
  beacon(k, 'CHOOSE YOUR REWARD', mid, y + 62, 2)
  deck.run.offer.forEach((_, i) =>
    landCard(k, deck, i, { x: gl + i * (cw + gap), y: y + 94, w: cw, h: cardH }),
  )
  nextLine(k, d, left, y + cardH + 116, w - bw - 18)
  prompt(k, d, !!deck.run.pick, left, y + cardH + 137, 2, w - bw - 18)
  startButton(k, deck, { x: gl + w - bw - 6, y: by, w: bw, h: bh }, 3)
}

function deskPlan(k: Kit, deck: Deck, d: RewardInfo, tier: number): RewardColumn {
  const { cx, aw } = k,
    G = (a: number, b: number, c: number) => [a, b, c][tier]!,
    s = DESK[tier]!,
    tsc = k.titleSc(['BATTLEFIELD CLEARED'], G(6, 5, 4), false, 14, aw - 24),
    cw = Math.min(280, Math.floor((aw - 32 - 48) / 3)),
    x0 = Math.round(cx - (3 * cw + 48) / 2),
    bh = Math.max(44, k.minU),
    keys =
      deck.focus === null
        ? ''
        : deck.run.pick
          ? 'ENTER START   ←→ CHANGE PICK'
          : '←→ MOVE   ENTER PICK',
    parts: RewardColumn['parts'] = [
      [
        7 * tsc,
        G(18, 14, 10),
        (y) => {
          title(k, 'BATTLEFIELD CLEARED', cx, y, tsc)
          k.titleFlames('BATTLEFIELD CLEARED', y, tsc, 7 * tsc, false, 14, cx)
        },
      ],
      [21, G(21, 14, 8), (y) => centered(k, d.name, cx, y, fit(d.name, 3, aw - 32), k.col.amber)],
      [18, G(24, 16, 10), (y) => strip(k, d, cx, y, aw - 32)],
      [21, G(31, 24, 18), (y) => beacon(k, 'CHOOSE YOUR REWARD', cx, y, 3)],
      [
        s.h,
        G(22, 16, 10),
        (y) =>
          deck.run.offer.forEach((_, i) =>
            deskCard(k, deck, i, { x: x0 + i * (cw + 24), y, w: cw, h: s.h }, s),
          ),
      ],
      [14, G(24, 14, 8), (y) => nextLine(k, d, cx, y, aw - 32)],
      [30, G(16, 12, 8), (y) => prompt(k, d, !!deck.run.pick, cx, y, 3, aw - 32)],
      [bh, G(22, 16, 12), (y) => startButton(k, deck, { x: cx - 110, y, w: 220, h: bh }, 2)],
      [14, 0, (y) => k.touch || centered(k, keys, cx, y, 2, k.col.dim)],
    ]
  return { total: parts.reduce((n, p) => n + p[0] + p[1], 0), parts }
}

function portPlan(k: Kit, deck: Deck, d: RewardInfo, tier: number): RewardColumn {
  const { cx, aw } = k,
    G = (a: number, b: number, c: number) => [a, b, c][tier]!,
    s = PORT[tier]!,
    tsc = k.titleSc(['BATTLEFIELD', 'CLEARED'], G(4, 4, 3), true, 8, aw - 24),
    w = Math.round(aw - 32),
    x = Math.round(cx - w / 2),
    cg = G(16, 10, 8),
    bh = Math.max(48, k.minU),
    parts: RewardColumn['parts'] = [
      [
        7 * tsc,
        G(10, 8, 6),
        (y) => {
          title(k, 'BATTLEFIELD', cx, y, tsc)
          k.titleFlames('BATTLEFIELD', y, tsc, 14 * tsc + G(10, 8, 6), true, 8, cx)
        },
      ],
      [7 * tsc, G(14, 12, 8), (y) => title(k, 'CLEARED', cx, y, tsc)],
      [14, G(14, 12, 8), (y) => centered(k, d.name, cx, y, fit(d.name, 2, w), k.col.amber)],
      [46, G(20, 14, 10), (y) => grid(k, d, x, y, w)],
      [14, G(22, 16, 12), (y) => beacon(k, 'CHOOSE YOUR REWARD', cx, y, 2)],
      [
        3 * s.h + 2 * cg,
        G(18, 14, 10),
        (y) =>
          deck.run.offer.forEach((_, i) =>
            portCard(k, deck, i, { x, y: y + i * (s.h + cg), w, h: s.h }, s),
          ),
      ],
      [14, G(14, 10, 8), (y) => nextLine(k, d, cx, y, w)],
      [30, G(12, 10, 10), (y) => prompt(k, d, !!deck.run.pick, cx, y, 2, w)],
      [bh, 0, (y) => startButton(k, deck, { x, y, w, h: bh }, 3)],
    ]
  return { total: parts.reduce((n, p) => n + p[0] + p[1], 0), parts }
}

/** The cards screen as one column, tighter from tier to tier. */
export function rewardPlan(k: Kit, deck: Deck, d: RewardInfo, tier: number): RewardColumn {
  return k.phone ? portPlan(k, deck, d, tier) : deskPlan(k, deck, d, tier)
}
