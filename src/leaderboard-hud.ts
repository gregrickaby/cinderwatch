import {
  NAME_LENGTH,
  fetchBoard,
  makesTopTen,
  postScore,
  validateName,
  type Entry,
} from './leaderboard'
import { ordinal, rowsFor, statusFor } from './leaderboard-rows'
import { cycleLetter, initialsName, moveCursor, newInitials, selectLetter } from './initials'
import { GAME_URL, INVITE_TEXT, challengeLink, shareText } from './challenge'
import { wavesText } from './command-score'
import * as PX from './pixelfont'
import { drawRewardsWide, rewardPlan, type Kit, type RewardInfo } from './reward-cards'
import { sendShare } from './share'
import type { Column, PlateOpts, PxOpts, UiRect } from './types'
import { sat } from './util'
import {
  SCREEN,
  cardDeck,
  choose,
  hoverFocus,
  pressStart,
  screenKey,
  screenUp,
  startOffer,
  type Choice,
  type Offer,
} from './screens'

export interface HudDraw {
  c: CanvasRenderingContext2D
  s: number
  W: number
  H: number
  /** pad, LH, g3 and mp are canvas pixels scaled by s. Wr is the right edge of the safe area. */
  pad: number
  LH: number
  Wr: number
  g3: number
  mp: number
  safe: number[]
  touch: boolean
  dpr: number
  colr: Record<string, string>
  plate: (x: number, y: number, w: number, h: number, o?: PlateOpts) => void
  text: (str: string, x: number, y: number, col?: string, o?: PxOpts) => void
  tw: (str: string) => number
  over: (x: number, y: number, w: number, h: number) => boolean
  click: () => void
  challenge: string
  cleared: ClearedInfo | null
}

export interface ClearedInfo {
  name: string
  next: string
  slain: string
  lives: string
  gold: string
  time: string
  ai: boolean
  left: number
  blocks: number
}

type Mode = 'none' | 'entry' | 'share' | 'board'

const FADE_START = 2
const SCREEN_AT = 3
const FADE_ALPHA = 0.9
const SHARE_MSG_MS = 2500

let board: Entry[] | null = null
let mode: Mode = 'none'
let initials = newInitials()
let msg = ''
let sending = false
let formWave = 0
let mine: Entry | null = null
let entryRun = 0
let overActive = false
let screenShown = false
let fetchDone = false
let result = ''
let fadeT = 0
let playAgain = false
let qualified = false
let savedName: string | null = null
let shareMsg = ''
let shareMsgUntil = 0
let shareBusy = false
let saveSeq = 0
let boardSeq = 0

export function boardLoaded() {
  return board !== null
}

export function overScreenUp() {
  return overActive && screenShown
}

let sound: () => void = () => {}

const blinkOn = () => Math.floor(performance.now() / 250) % 2 === 0

export function modalOpen() {
  return mode !== 'none' || overActive || screenUp(SCREEN)
}

const shareMsgNow = () => (performance.now() < shareMsgUntil ? shareMsg : '')

const shareButtonsUp = () => overActive && screenShown && mode === 'board'

export function lbState() {
  return {
    mode,
    over: overActive,
    screen: screenShown,
    name: initialsName(initials),
    cursor: initials.cursor,
    msg,
    sending,
    shareMsg: shareMsgNow(),
    shareBusy,
    shareButtons: shareButtonsUp(),
    saved: savedName ?? '',
    blink: blinkOn(),
    rows: board ? rowsFor(board).map((r) => ({ ...r, label: ordinal(r.rank) })) : null,
  }
}

export function loadBoard() {
  void fetchBoard().then((b) => {
    board = b
  })
}

function openBoard() {
  mode = 'board'
}

function closeModal() {
  mode = 'none'
}

export function beginOver(wave: number, label: string) {
  const run = ++entryRun
  formWave = wave
  result = label
  overActive = true
  screenShown = false
  mode = 'none'
  mine = null
  qualified = false
  savedName = null
  sending = false
  shareMsg = ''
  shareMsgUntil = 0
  shareBusy = false
  playAgain = false
  fadeT = 0
  fetchDone = board !== null
  if (!board) {
    void fetchBoard().then((b) => {
      if (run !== entryRun) return
      board = b
      fetchDone = true
    })
  }
}

export function cancelOver() {
  entryRun++
  if (overActive) mode = 'none'
  overActive = false
  screenShown = false
}

export function overTick(t: number) {
  if (!overActive) return
  fadeT = t
  if (screenShown || t < SCREEN_AT || !fetchDone) return
  screenShown = true
  qualified = !!board && makesTopTen(board, formWave)
  if (qualified) {
    initials = newInitials()
    msg = ''
    mode = 'entry'
  } else mode = 'board'
}

export function defeatHeld() {
  return overActive
}

export function consumePlayAgain() {
  const p = playAgain
  playAgain = false
  return p
}

function restart() {
  entryRun++
  sending = false
  playAgain = true
  overActive = false
  screenShown = false
  mode = 'none'
}

async function save() {
  if (sending) return
  const checked = validateName(initialsName(initials))
  if (!checked.ok) {
    msg = checked.reason
    return
  }
  sending = true
  msg = ''
  const run = entryRun,
    wave = formWave,
    seq = ++saveSeq
  const res = await postScore(checked.name, wave)
  if (res.ok && seq > boardSeq) {
    board = res.board
    boardSeq = seq
  }
  if (run !== entryRun) return
  sending = false
  if (!res.ok) {
    if (mode === 'entry') msg = res.reason
    return
  }
  mine = { name: checked.name, wave }
  savedName = checked.name
  if (mode === 'entry') mode = 'board'
}

function skip() {
  mine = null
  mode = 'board'
}

function startShare(text: string, url: string) {
  if (shareBusy) return
  const run = entryRun
  shareBusy = true
  void sendShare(text, url).then((r) => {
    if (run !== entryRun || !overActive) return
    shareBusy = false
    if (r !== 'copied' && r !== 'failed') return
    shareMsg = r === 'copied' ? 'LINK COPIED' : 'COULD NOT COPY THE LINK'
    shareMsgUntil = performance.now() + SHARE_MSG_MS
  })
}

function shareRun(name: string) {
  startShare(shareText(formWave), challengeLink(name, formWave))
}

function shareScore() {
  if (!shareButtonsUp() || shareBusy) return
  if (!formWave) {
    startShare(INVITE_TEXT, GAME_URL)
    return
  }
  if (savedName) {
    shareRun(savedName)
    return
  }
  initials = newInitials()
  msg = ''
  mode = 'share'
}

function invite() {
  if (!shareButtonsUp()) return
  startShare(INVITE_TEXT, GAME_URL)
}

function confirmShare() {
  const checked = validateName(initialsName(initials))
  if (!checked.ok) {
    msg = checked.reason
    return
  }
  msg = ''
  savedName = checked.name
  mode = 'board'
  shareRun(checked.name)
}

function cancelShare() {
  msg = ''
  mode = 'board'
}

export function handleModalKey(key: string, modifier = false): boolean {
  if (screenUp(SCREEN)) {
    if (screenKey(SCREEN, key)) sound()
    return true
  }
  if (mode === 'board') {
    if (overActive) {
      if (key === 'Enter' || key === ' ') {
        sound()
        restart()
      } else if (!modifier && shareButtonsUp() && (key === 's' || key === 'S')) {
        sound()
        shareScore()
      } else if (!modifier && shareButtonsUp() && (key === 'i' || key === 'I')) {
        sound()
        invite()
      }
    } else if (key === 'Escape' || key === 'Enter' || key === ' ') {
      sound()
      closeModal()
    }
    return true
  }
  if (mode !== 'entry' && mode !== 'share') return true
  const sharing = mode === 'share'
  if (key === 'ArrowUp') initials = cycleLetter(initials, 1)
  else if (key === 'ArrowDown') initials = cycleLetter(initials, -1)
  else if (key === 'ArrowLeft') initials = moveCursor(initials, -1)
  else if (key === 'ArrowRight') initials = moveCursor(initials, 1)
  else if (key === 'Enter') {
    if (sharing) confirmShare()
    else void save()
  } else if (key === 'Escape') {
    if (sharing) cancelShare()
    else skip()
  } else return true
  sound()
  return true
}

export function buttonSize(h: HudDraw) {
  const pad = 5 * h.s
  return { w: h.tw('Leaderboard') + pad * 2, h: PX.LINE * h.s + pad * 2 - h.s }
}

export function drawBoardButton(h: HudDraw, x: number, y: number): UiRect {
  const { w, h: bh } = buttonSize(h),
    hot = h.over(x, y, w, bh)
  h.plate(x, y, w, bh, hot ? { bd: h.colr.bdHi, bg: h.colr.bg2 } : { bd: '#8a6a3a' })
  h.text('Leaderboard', x + 5 * h.s, y + 4 * h.s, h.colr.amber)
  return { id: 'lb', x, y, w, h: bh, hot, fn: openBoard, hud: true }
}

const EMBER_D = '#7a2a14'
const YEL = '#ffe2a0'
const BTN_BG = '#181b26'
const BTN_HOT = '#262b3b'
const RANK_COLS = ['amber', 'tx', 'ember', 'cold', 'ok', 'tx', 'amber', 'ember', 'cold', 'ok']
const FLAME_FRAMES = ['flame', 'flame2', 'flame', 'flame3']
const GOLD_D = '#a8742a'

type Kind = 'primary' | 'normal' | 'quiet'

interface Plan {
  end: number
  ok: boolean
  draw: () => void
}

/** The canvas, palette and safe area of the frame being drawn. */
interface View {
  h: HudDraw
  c: CanvasRenderingContext2D
  colr: Record<string, string>
  amber: string
  dim: string
  tx: string
  ember: string
  dark: string
  k: number
  top0: number
  bot: number
  left: number
  cx: number
  aw: number
  phone: boolean
  minU: number
  rects: UiRect[]
}

/** The layout shared by the game over screen and the table. */
interface Foot {
  entry: boolean
  sharing: boolean
  shareRow: boolean
  wave: number
  bh: number
  byBase: number
  px: number
  pw: number
  psc: number
  bottomBase: number
  by: number
  bottomTop: number
}

let view: View

const foot: Foot = {
  entry: false,
  sharing: false,
  shareRow: false,
  wave: 0,
  bh: 0,
  byBase: 0,
  px: 0,
  pw: 0,
  psc: 0,
  bottomBase: 0,
  by: 0,
  bottomTop: 0,
}

function newView(h: HudDraw): View {
  return {
    h,
    c: h.c,
    colr: h.colr,
    amber: '',
    dim: '',
    tx: '',
    ember: '',
    dark: '',
    k: 1,
    top0: 0,
    bot: 0,
    left: 0,
    cx: 0,
    aw: 0,
    phone: false,
    minU: 0,
    rects: [],
  }
}

function setView(h: HudDraw) {
  view ??= newView(h)
  const { W, H } = h,
    colr = h.colr as Record<string, string>,
    k = Math.max(1, Math.round(h.dpr)),
    [iL, iT, iR, iB] = h.safe as [number, number, number, number],
    left = iL / k,
    right = (W - iR) / k,
    aw = right - left
  view.h = h
  view.c = h.c
  view.colr = colr
  view.amber = colr.amber!
  view.dim = colr.dim!
  view.tx = colr.tx!
  view.ember = colr.ember!
  view.dark = colr.dark!
  view.k = k
  view.left = left
  view.top0 = iT / k
  view.bot = (H - iB) / k
  view.cx = Math.round((left + right) / 2)
  view.aw = aw
  view.phone = aw < 600
  view.minU = h.touch ? Math.ceil((44 * h.dpr) / k) : 0
  view.rects = []
}

export function drawModal(h: HudDraw): UiRect[] | null {
  const scr = screenUp(SCREEN) && mode === 'none' && !overActive
  if (mode === 'none' && !overActive && !scr) return null
  sound = h.click
  const { c, W, H } = h,
    a = overActive ? FADE_ALPHA * sat(fadeT - FADE_START) : 0.9
  c.clearRect(0, 0, W, H)
  c.fillStyle = 'rgba(9,11,17,' + a + ')'
  c.fillRect(0, 0, W, H)
  const backdrop: UiRect = { id: 'lb-backdrop', x: 0, y: 0, w: W, h: H, fn: () => {}, hud: true }
  if (mode === 'none' && !scr) return [backdrop]

  setView(h)
  const { rects } = view

  if (scr) {
    if (h.cleared) drawCleared(h.cleared)
    else drawStart()
    rects.push(backdrop)
    return rects
  }

  setFoot()
  if (foot.entry) {
    if (shortWide()) drawEntryWide()
    else pick(entryPlan, view.phone ? 5 : 1)
  } else pick(boardPlan, foot.shareRow && !view.phone ? 2 : 1)
  rects.push(backdrop)
  return rects
}

const X = (n: number) => Math.round(n * view.k)

function T(str: string, x: number, y: number, sc: number, col: string, o: PxOpts = {}) {
  PX.text(view.c, str, X(x), X(y), sc * view.k, col, o)
}

function fill(x: number, y: number, w: number, hh: number, col: string) {
  view.c.fillStyle = col
  view.c.fillRect(X(x), X(y), X(w), X(hh))
}

function icon(name: string, x: number, y: number, sc: number, flip = false, al = 1) {
  const { c, k } = view,
    ih = (PX.iconSize(name)[1] ?? 0) * sc * k,
    iy = X(y)
  c.save()
  if (flip) {
    c.translate(0, 2 * iy + ih)
    c.scale(1, -1)
  }
  PX.icon(c, name, X(x), iy, sc * k, al)
  c.restore()
}

function mk(id: string, x: number, y: number, w: number, hh: number, fn: () => void) {
  const r = { x: X(x), y: X(y), w: X(w), h: X(hh) },
    hot = view.h.over(r.x, r.y, r.w, r.h)
  view.rects.push({ id, ...r, hot, fn, hud: true })
  return hot
}

function box(x: number, y: number, w: number, hh: number, bd: string, bg: string) {
  fill(x + 2, y + 2, w - 4, hh - 4, bg)
  fill(x + 2, y, w - 4, 2, bd)
  fill(x + 2, y + hh - 2, w - 4, 2, bd)
  fill(x, y + 2, 2, hh - 4, bd)
  fill(x + w - 2, y + 2, 2, hh - 4, bd)
}

function button(
  id: string,
  x: number,
  y: number,
  w: number,
  hh: number,
  label: string,
  sc: number,
  kind: Kind,
  fn: () => void,
  focus?: boolean,
) {
  const { h, colr, amber, tx, dim, dark } = view
  const over = mk(id, x, y, w, hh, () => {
      h.click()
      fn()
    }),
    hot = focus ?? over
  const bd = kind === 'primary' ? YEL : kind === 'normal' ? amber : colr.bd!,
    bg = hot ? (kind === 'primary' ? YEL : BTN_HOT) : kind === 'primary' ? amber : BTN_BG,
    col = kind === 'primary' ? dark : kind === 'normal' ? tx : dim
  box(x, y, w, hh, bd, bg)
  T(label, x + w / 2, y + (hh - 7 * sc) / 2, sc, col, { align: 'c' })
  return over
}

/** Draws the first plan, from tier 0 up to `last`, that fits above the buttons. */
function pick(build: (t: number) => Plan, last = 1) {
  let p = build(0)
  for (let t = 1; t <= last && !p.ok; t++) p = build(t)
  p.draw()
}

function flames(w: number, fy: number, fs: number, gap: number, mid = view.cx, anim = false) {
  const f = Math.floor(performance.now() / 125),
    pick = (i: number) => (anim ? FLAME_FRAMES[(f + i) % 4]! : 'flame')
  icon(pick(0), mid - w / 2 - gap - 8 * fs, fy, fs)
  icon(pick(1), mid + w / 2 + gap, fy, fs)
}

function beacon(str: string, y: number, sc: number, mid = view.cx, anim = false) {
  T(str, mid, y, sc, view.ember, { align: 'c', shadow: EMBER_D })
  flames(PX.width(str, sc), y - Math.round(1.5 * sc), sc, 12, mid, anim)
}

function dots(x0: number, x1: number, ty: number, sc: number, col: string) {
  for (let dx = x0; dx < x1; dx += 3 * sc) fill(dx, ty + 6 * sc, sc, sc, col)
}

function heading(str: string, y: number, sc: number, col: string, sh: string) {
  T(str, view.cx, y, PX.fit(str, sc, view.aw - 24), col, { align: 'c', shadow: sh })
}

/** Draws the loosest tier of a start, cleared or initials column that leaves `spare` of the height `ah`. */
function drawColumn(build: (tier: number) => Column, ah: number, spare = 40) {
  let plan = build(0)
  for (let t = 1; t <= 2 && plan.total > ah - spare; t++) plan = build(t)
  let y = Math.round(view.top0 + Math.max(6, (ah - plan.total) * 0.45))
  for (const [hh, gap, f] of plan.parts) {
    f(y)
    y += hh + gap
  }
}

/** A window too short to stack a screen, which takes two columns. */
function shortWide() {
  const { aw, top0, bot } = view,
    ah = bot - top0
  return aw > ah * 1.25 && ah < 480
}

function startButton(x: number, y: number, w: number, sbh: number, psc2: number) {
  button('start', x, y, w, sbh, 'START', psc2, 'primary', () => void pressStart(SCREEN))
}

// The gap between two paired buttons, and between the battlefield caption and CONTINUE.
const PAIR_GAP = 10
const CAPTION_H = 14 + PAIR_GAP

function choiceButton(
  offer: Offer,
  id: Choice,
  x: number,
  y: number,
  w: number,
  hh: number,
  sc: number,
) {
  const focused = offer.focus === id,
    kind = id === 'continue' ? 'primary' : 'normal'
  if (focused) box(x - 4, y - 4, w + 8, hh + 8, view.colr.bdHi!, view.dark)
  const press = () => void choose(SCREEN, id)
  hoverFocus(offer, id, button(id, x, y, w, hh, id.toUpperCase(), sc, kind, press, focused))
}

/** START, or CONTINUE and START: side by side where both labels fit, else stacked. */
function startChoices(w: number, room: number, sbh: number, psc2: number) {
  const offer = startOffer(SCREEN)
  if (!offer)
    return {
      h: sbh,
      draw: (mid: number, y: number) => startButton(Math.round(mid - w / 2), y, w, sbh, psc2),
    }
  const half = Math.min(w, Math.floor((room - PAIR_GAP) / 2)),
    side = half >= PX.width('CONTINUE', psc2) + 24,
    bw = side ? half : w,
    wide = side ? 2 * bw + PAIR_GAP : bw
  return {
    h: CAPTION_H + (side ? sbh : 2 * sbh + PAIR_GAP),
    draw: (mid: number, y: number) => {
      const x = Math.round(mid - wide / 2),
        by = y + CAPTION_H
      T('BATTLEFIELD ' + offer.battlefield, x + bw / 2, y, 2, view.amber, { align: 'c' })
      choiceButton(offer, 'continue', x, by, bw, sbh, psc2)
      if (side) choiceButton(offer, 'start', x + bw + PAIR_GAP, by, bw, sbh, psc2)
      else choiceButton(offer, 'start', x, by + sbh + PAIR_GAP, bw, sbh, psc2)
    },
  }
}

type StartRow = [string, string, string, string]

function startTitleSize(cap: number) {
  const { phone, aw } = view,
    gap = phone ? 8 : 12,
    fsOf = (s: number) => Math.max(2, Math.round((7 * s) / 9))
  let sc = cap
  while (sc > 2 && PX.width('CINDERWATCH', sc) + 2 * (8 * fsOf(sc) + gap) > aw - 24) sc--
  return { sc, fs: fsOf(sc), gap }
}

function startTitle(y: number, sc: number, fs: number, gap: number) {
  const { cx, ember } = view
  T('CINDERWATCH', cx, y, sc, ember, { align: 'c', shadow: EMBER_D })
  flames(PX.width('CINDERWATCH', sc), y + Math.round((7 * sc - 10 * fs) / 2), fs, gap, cx, true)
}

function challengeLine(y: number) {
  const { h, cx, aw, amber } = view
  if (h.challenge) T(h.challenge, cx, y, PX.fit(h.challenge, 2, aw - 32), amber, { align: 'c' })
}

const iconH = (name: string, is: number) => (PX.iconSize(name)[1] ?? 0) * is

const iconW = (rows: StartRow[], is: number) =>
  Math.max(...rows.map((r) => (PX.iconSize(r[0])[0] ?? 0) * is))

function startRow(
  r: StartRow,
  x: number,
  y: number,
  rh: number,
  is: number,
  l1: number,
  l2: number,
  tw0: number,
) {
  icon(r[0], x, y + Math.round((rh - iconH(r[0], is)) / 2), is)
  const ty = y + Math.round((rh - (l2 ? 7 * l1 + 5 + 7 * l2 : 7 * l1)) / 2)
  T(r[1], x + tw0, ty, l1, r[3])
  if (l2) T(r[2], x + tw0, ty + 7 * l1 + 5, l2, view.dim)
}

function drawStart() {
  const { h, bot, top0, phone, minU, amber, tx } = view,
    ah = bot - top0,
    land = shortWide(),
    sbh = Math.max(phone ? 48 : 40, minU),
    psc2 = phone || land ? 3 : 2,
    rows = [
      ['skull', 'MONSTERS ATTACK', 'THEY WANT YOUR BEACON', tx],
      ['helm', 'AI PLAYS FOR YOU', 'PRESS START AND WATCH', amber],
      ['hand', 'TAKE OVER ANY TIME', (h.touch ? 'TAP' : 'CLICK') + ' A ROUND STONE PAD', tx],
    ] as StartRow[]
  if (land) drawStartWide(rows, ah, sbh, psc2)
  else drawColumn((tier) => startPlan(tier, rows, sbh, psc2), ah)
}

/** The start screen on a short, wide window: rows on the left, START on the right. */
function drawStartWide(rows: StartRow[], ah: number, sbh: number, psc2: number) {
  const { h, top0, cx, aw } = view
  const t = startTitleSize(6),
    is = 3,
    iw = iconW(rows, is),
    gapI = 12,
    colGap = 36,
    rightW = Math.max(PX.width('LIGHT THE BEACON', 2) + 2 * (16 + 12), 200),
    availL = aw - 32 - colGap - rightW - iw - gapI
  let l1 = 3
  for (const r of rows) l1 = Math.min(l1, PX.fit(r[1], 3, availL))
  const leftW = iw + gapI + Math.max(...rows.map((r) => PX.width(r[1], l1))),
    rowH = Math.max(...rows.map((r) => iconH(r[0], is)), 7 * l1),
    roomy = 7 * t.sc + (h.challenge ? 28 : 0) + 28 + 3 * rowH + 2 * 20 <= ah - 24,
    rowG = roomy ? 20 : 14,
    rowsH = 3 * rowH + 2 * rowG,
    choices = startChoices(200, rightW, sbh, psc2),
    side = choices.h + 14 + 14,
    block = startOffer(SCREEN) ? Math.max(rowsH, side) : rowsH,
    titleH = 7 * t.sc + (h.challenge ? 28 : 0) + (roomy ? 28 : 18),
    total = titleH + block,
    y0 = Math.round(top0 + Math.max(6, (ah - total) / 2)),
    gl = Math.round(cx - (leftW + colGap + rightW) / 2),
    rcx = gl + leftW + colGap + rightW / 2,
    by0 = y0 + titleH + Math.round((block - side) / 2)
  startTitle(y0, t.sc, t.fs, t.gap)
  challengeLine(y0 + 7 * t.sc + 14)
  rows.forEach((r, i) =>
    startRow(
      r,
      gl,
      y0 + titleH + Math.round((block - rowsH) / 2) + i * (rowH + rowG),
      rowH,
      is,
      l1,
      0,
      iw + gapI,
    ),
  )
  if (blinkOn()) beacon('LIGHT THE BEACON', by0, 2, rcx, true)
  choices.draw(rcx, by0 + 28)
}

function startPlan(tier: number, rows: StartRow[], sbh: number, psc2: number): Column {
  const { h, cx, aw, phone } = view
  const small = tier > 1,
    G = (wide: number, n: number) => (tier === 0 ? wide : small ? Math.round(n * 0.6) : n),
    t = startTitleSize(phone ? 12 : small ? 6 : 10),
    is = small ? 2 : phone ? 3 : 4,
    iw = iconW(rows, is),
    gapI = 12,
    availT = aw - 32 - iw - gapI
  let l1 = 3,
    l2 = 2
  for (const r of rows) {
    l1 = Math.min(l1, PX.fit(r[1], 3, availT))
    l2 = Math.min(l2, PX.fit(r[2], 2, availT))
  }
  const textW = Math.max(...rows.map((r) => Math.max(PX.width(r[1], l1), PX.width(r[2], l2)))),
    rowL = Math.round(cx - (iw + gapI + textW) / 2),
    rowH = Math.max(...rows.map((r) => iconH(r[0], is)), 7 * l1 + 5 + 7 * l2),
    rowG = G(phone ? 34 : 32, phone ? 26 : 24),
    ps = phone ? 2 : 3,
    bw = phone ? Math.round(aw - 32) : 220,
    parts: [number, number, (y: number) => void][] = []
  parts.push([
    7 * t.sc,
    G(phone ? 48 : 52, phone ? 28 : 30),
    (y) => startTitle(y, t.sc, t.fs, t.gap),
  ])
  if (h.challenge) parts.push([14, G(30, 20), challengeLine])
  parts.push([
    3 * rowH + 2 * rowG,
    G(phone ? 64 : 60, phone ? 40 : 36),
    (y) =>
      rows.forEach((r, i) => startRow(r, rowL, y + i * (rowH + rowG), rowH, is, l1, l2, iw + gapI)),
  ])
  parts.push([
    7 * ps,
    G(phone ? 32 : 30, phone ? 20 : 18),
    (y) => blinkOn() && beacon('LIGHT THE BEACON', y, ps, cx, true),
  ])
  const choices = startChoices(bw, aw - 32, sbh, psc2)
  parts.push([choices.h, 0, (y) => choices.draw(cx, y)])
  const total = parts.reduce((n, p) => n + p[0] + p[1], 0)
  return { total, parts }
}

type Stat = [string, string, string]

function statRow(s: Stat, x: number, y: number, w: number, sc: number, rh: number) {
  const { tx, amber, colr } = view,
    is = sc >= 3 ? 3 : 2,
    iw = 9 * is,
    ty = y + Math.round((rh - 7 * sc) / 2)
  icon(
    s[0],
    x + Math.round((iw - (PX.iconSize(s[0])[0] ?? 0) * is) / 2),
    y + Math.round((rh - (PX.iconSize(s[0])[1] ?? 0) * is) / 2),
    is,
  )
  const lx = x + iw + 10,
    vw = PX.width(s[2], sc)
  T(s[1], lx, ty, sc, tx)
  T(s[2], x + w, ty, sc, amber, { align: 'r' })
  dots(lx + PX.width(s[1], sc) + 6 * sc, x + w - vw - 6 * sc, ty, sc, colr.bd!)
}

const statW = (stats: Stat[], sc: number) =>
  9 * (sc >= 3 ? 3 : 2) +
  10 +
  Math.max(...stats.map((s) => PX.width(s[1], sc) + 12 * sc + PX.width(s[2], sc)))

function countdownBar(
  blocks: number,
  mid: number,
  y: number,
  bw: number,
  gap: number,
  bhh: number,
) {
  const { amber, colr } = view,
    total = 10 * bw + 9 * gap
  for (let i = 0; i < 10; i++)
    fill(Math.round(mid - total / 2 + i * (bw + gap)), y, bw, bhh, i < blocks ? amber : colr.bd!)
}

function nextLine(next: string, mid: number, y: number, sc: number) {
  const str = 'NEXT: ' + next,
    sc2 = PX.fit(str, sc, view.aw - 32 - 40),
    w = PX.width(str, sc2) + 9 * sc2 + 8,
    x = Math.round(mid - w / 2)
  icon('banner', x, y + Math.round((7 * sc2 - 10 * sc2) / 2), sc2)
  T(str, x + 9 * sc2 + 8, y, sc2, view.tx)
}

function countdown(d: ClearedInfo, mid: number, y: number, sc: number, bw: number, gap: number) {
  const str = 'AI STARTS IN ' + d.left,
    w = PX.width(str, sc) + 9 * sc + 8,
    x = Math.round(mid - w / 2)
  icon('helm', x, y + Math.round((7 * sc - 8 * sc) / 2), sc)
  T(str, x + 9 * sc + 8, y, sc, view.amber)
  countdownBar(d.blocks, mid, y + 7 * sc + 10, bw, gap, 8)
}

const flameSc = (sc: number, stack: boolean) =>
  Math.max(2, Math.round(stack ? sc * 0.9 : (7 * sc) / 9))

function titleSc(strs: string[], cap: number, stack: boolean, gap: number, avail: number) {
  const wide = Math.max(...strs.map((x) => PX.width(x, 1)))
  let sc = cap
  while (sc > 2 && wide * sc + 2 * (8 * flameSc(sc, stack) + gap) > avail) sc--
  return sc
}

function titleFlames(
  str: string,
  y: number,
  sc: number,
  block: number,
  stack: boolean,
  gap: number,
  mid: number,
) {
  const fs = flameSc(sc, stack)
  flames(PX.width(str, sc), y + Math.round((block - 10 * fs) / 2), fs, gap, mid, true)
}

function drawCleared(d: ClearedInfo) {
  const { bot, top0, phone, minU } = view,
    ah = bot - top0,
    land = shortWide(),
    sbh = Math.max(phone ? 48 : 40, minU),
    psc2 = phone || land ? 3 : 2,
    stats = [
      ['skull', 'MONSTERS SLAIN', d.slain],
      ['flame', 'LIVES LOST', d.lives],
      ['coin', 'GOLD EARNED', d.gold],
      ['hourglass', 'TIME', d.time],
    ] as Stat[]
  const deck = cardDeck(SCREEN)
  if (deck) {
    const kit = setKit(ah),
      info = rewardInfo(d)
    // A desktop window can be too short for the column without being short and wide.
    const cut = !view.phone && rewardPlan(kit, deck, info, 2).total + 6 > ah
    if (land || cut) drawRewardsWide(kit, deck, info)
    else drawColumn((tier) => rewardPlan(kit, deck, info, tier), ah)
  } else if (land) drawClearedWide(d, stats, ah, sbh, psc2)
  else drawColumn((tier) => clearedPlan(tier, d, stats, sbh, psc2), ah)
}

// One kit for every frame, filled from the view as it is drawn.
let kit: Kit

function newKit(): Kit {
  return {
    cx: 0,
    aw: 0,
    top0: 0,
    ah: 0,
    minU: 0,
    phone: false,
    touch: false,
    col: {
      amber: '',
      dim: '',
      tx: '',
      ember: '',
      dark: '',
      emberDark: EMBER_D,
      yel: YEL,
      gold: GOLD_D,
      bd: '',
      bdHi: '',
      btn: BTN_BG,
      hot: BTN_HOT,
    },
    click: () => view.h.click(),
    T,
    fill,
    icon,
    box,
    mk,
    flames,
    flameName: (i) => FLAME_FRAMES[(Math.floor(performance.now() / 125) + i) % 4]!,
    titleSc,
    titleFlames,
  }
}

function setKit(ah: number): Kit {
  kit ??= newKit()
  const { colr } = view,
    { col } = kit
  kit.cx = view.cx
  kit.aw = view.aw
  kit.top0 = view.top0
  kit.ah = ah
  kit.minU = view.minU
  kit.phone = view.phone
  kit.touch = view.h.touch
  col.amber = view.amber
  col.dim = view.dim
  col.tx = view.tx
  col.ember = view.ember
  col.dark = view.dark
  col.bd = colr.bd!
  col.bdHi = colr.bdHi!
  return kit
}

// The cards screen shows the lives lost without the most there were.
function rewardInfo(d: ClearedInfo): RewardInfo {
  return {
    name: d.name,
    next: d.next,
    ai: d.ai,
    left: d.left,
    blocks: d.blocks,
    stats: [
      ['skull', 'MONSTERS SLAIN', 'SLAIN', d.slain],
      ['flame', 'LIVES LOST', 'LOST', d.lives.split(' ')[0]!],
      ['coin', 'GOLD EARNED', 'GOLD', d.gold],
      ['hourglass', 'TIME', 'TIME', d.time],
    ],
  }
}

/** The cleared screen on a short, wide window: results on the left, START on the right. */
function drawClearedWide(d: ClearedInfo, stats: Stat[], ah: number, sbh: number, psc2: number) {
  const { top0, cx, aw, amber } = view
  const bw = 170,
    LW = aw - 32 - bw - 28,
    gl = Math.round(cx - (aw - 32) / 2),
    lmid = gl + LW / 2
  let sc = 2
  while (sc > 1 && 2 * statW(stats, sc) + 36 > LW) sc--
  const cw = Math.min(statW(stats, sc), Math.floor((LW - 36) / 2)),
    rh = 9 * (sc >= 3 ? 3 : 2) + 6,
    tsc = titleSc(['BATTLEFIELD CLEARED'], 4, false, 10, LW),
    tail = d.ai ? 7 * 2 + 10 + 8 : 14,
    wideTotal = 7 * tsc + 20 + 14 + 22 + 2 * rh + 16 + 26 + 14 + 20 + tail,
    roomy = wideTotal <= ah - 24,
    gT = roomy ? 20 : 12,
    gN = roomy ? 22 : 14,
    gR = roomy ? 16 : 10,
    gS = roomy ? 26 : 16,
    gC = roomy ? 20 : 12,
    total = 7 * tsc + gT + 14 + gN + 2 * rh + gR + gS + 14 + gC + tail,
    y0 = Math.round(top0 + Math.max(6, (ah - total) / 2))
  let y = y0
  T('BATTLEFIELD CLEARED', lmid, y, tsc, YEL, { align: 'c', shadow: GOLD_D })
  titleFlames('BATTLEFIELD CLEARED', y, tsc, 7 * tsc, false, 10, lmid)
  y += 7 * tsc + gT
  T(d.name, lmid, y, 2, amber, { align: 'c' })
  y += 14 + gN
  const sy = y
  stats.forEach((s, i) =>
    statRow(
      s,
      Math.round(lmid - cw - 18 + (i % 2) * (cw + 36)),
      sy + Math.floor(i / 2) * (rh + gR),
      cw,
      sc,
      rh,
    ),
  )
  y += 2 * rh + gR + gS
  nextLine(d.next, lmid, y, 2)
  y += 14 + gC
  if (d.ai) countdown(d, lmid, y, 2, 14, 4)
  else if (blinkOn()) beacon('LIGHT THE NEXT BEACON', y, 2, lmid, true)
  startButton(Math.round(gl + LW + 28), Math.round(sy + (y - sy) / 2 - sbh / 2 + 10), bw, sbh, psc2)
}

function clearedPlan(
  tier: number,
  d: ClearedInfo,
  stats: Stat[],
  sbh: number,
  psc2: number,
): Column {
  const { cx, aw, phone, amber } = view
  const small = tier > 1,
    G = (wide: number, n: number) => (tier === 0 ? wide : small ? Math.round(n * 0.6) : n),
    sc = small || phone ? 2 : 3,
    rh = 9 * (sc >= 3 ? 3 : 2) + (tier === 0 ? (phone ? 16 : 24) : phone ? 12 : 18),
    rw = Math.min(520, aw - 32),
    bw = phone ? Math.round(aw - 32) : 220,
    ps = phone ? 2 : 3,
    parts: [number, number, (y: number) => void][] = []
  let tsc = 0
  if (phone) {
    tsc = titleSc(['BATTLEFIELD', 'CLEARED'], 8, true, 8, aw - 24)
    parts.push([
      7 * tsc,
      G(14, 14),
      (y) => {
        heading('BATTLEFIELD', y, tsc, YEL, GOLD_D)
        titleFlames('BATTLEFIELD', y, tsc, 14 * tsc + G(14, 14), true, 8, cx)
      },
    ])
    parts.push([7 * tsc, G(40, 22), (y) => heading('CLEARED', y, tsc, YEL, GOLD_D)])
  } else {
    tsc = titleSc(['BATTLEFIELD CLEARED'], small ? 5 : 8, false, 14, aw - 24)
    parts.push([
      7 * tsc,
      G(36, 20),
      (y) => {
        heading('BATTLEFIELD CLEARED', y, tsc, YEL, GOLD_D)
        titleFlames('BATTLEFIELD CLEARED', y, tsc, 7 * tsc, false, 14, cx)
      },
    ])
  }
  parts.push([
    7 * 3,
    G(phone ? 50 : 52, phone ? 28 : 30),
    (y) => T(d.name, cx, y, PX.fit(d.name, 3, aw - 32), amber, { align: 'c' }),
  ])
  const rsc = PX.fit(stats.map((s) => s[1]).sort((a, b) => b.length - a.length)[0]!, sc, rw / 2)
  parts.push([
    4 * rh,
    G(phone ? 52 : 50, phone ? 30 : 28),
    (y) => stats.forEach((s, i) => statRow(s, Math.round(cx - rw / 2), y + i * rh, rw, rsc, rh)),
  ])
  parts.push([7 * ps, G(phone ? 44 : 40, phone ? 26 : 24), (y) => nextLine(d.next, cx, y, ps)])
  if (d.ai)
    parts.push([
      7 * ps + 10 + 8,
      G(phone ? 38 : 36, phone ? 22 : 20),
      (y) => countdown(d, cx, y, ps, phone ? 16 : 20, 4),
    ])
  else
    parts.push([
      7 * ps,
      G(phone ? 38 : 36, phone ? 22 : 20),
      (y) => blinkOn() && beacon('LIGHT THE NEXT BEACON', y, ps, cx, true),
    ])
  parts.push([sbh, 0, (y) => startButton(Math.round(cx - bw / 2), y, bw, sbh, psc2)])
  return { total: parts.reduce((n, p) => n + p[0] + p[1], 0), parts }
}

function setFoot() {
  const { phone, minU, bot, left, cx, aw } = view
  const sharing = mode === 'share',
    entry = mode === 'entry' || sharing,
    bh = Math.max(phone ? 48 : 40, minU),
    byBase = phone ? bot - 20 - bh - 56 : Math.floor(bot) - 28 - bh
  foot.sharing = sharing
  foot.entry = entry
  foot.shareRow = shareButtonsUp()
  foot.wave = formWave
  foot.bh = bh
  foot.byBase = byBase
  foot.px = phone ? Math.round(left + 16) : cx - 110
  foot.pw = phone ? Math.round(aw - 32) : 220
  foot.psc = phone ? 3 : 2
  foot.bottomBase = entry ? byBase - (phone ? 16 : 20) : byBase - (phone ? 40 : 57)
  foot.by = byBase
  foot.bottomTop = foot.bottomBase
}

function playRow(compact?: { x: number; w: number }) {
  const { cx, phone, colr } = view,
    { by, bh, psc, px, pw, entry } = foot
  const bx = compact ? compact.x : px,
    bw = compact ? compact.w : pw
  if (overActive)
    button('lb-play', bx, by, bw, bh, 'PLAY AGAIN', psc, entry ? 'normal' : 'primary', restart)
  else button('lb-close', bx, by, bw, bh, 'CLOSE', psc, 'primary', closeModal)
  const note = shareMsgNow()
  if (note) {
    const y = compact ? by - 22 : by - (phone ? 26 : 41) + (phone ? 0 : 3)
    T(note, cx, y, 2, shareMsg === 'LINK COPIED' ? colr.ok! : colr.red!, { align: 'c' })
  } else if (overActive && !entry && !compact && blinkOn()) {
    beacon('LIGHT THE BEACON', by - (phone ? 26 : 41), phone ? 2 : 3)
  }
}

function shareButtons(y: number, hh: number, L: number, R: number) {
  const { psc } = foot,
    gap = 10,
    bw = Math.floor((R - L - gap) / 2),
    sc = Math.min(PX.fit('SHARE SCORE', psc, bw - 12), PX.fit('INVITE', psc, bw - 12))
  button('lb-share', L, y, bw, hh, 'SHARE SCORE', sc, 'normal', shareScore)
  button('lb-invite', R - bw, y, bw, hh, 'INVITE', sc, 'normal', invite)
}

function shareRowCompact(L: number, R: number) {
  const { by, bh, psc } = foot,
    gap = 10,
    side = Math.floor((R - L - gap * 2) * 0.33),
    mid = R - L - gap * 2 - side * 2,
    sc = Math.min(PX.fit('SHARE SCORE', psc, side - 12), PX.fit('INVITE', psc, side - 12))
  button('lb-share', L, by, side, bh, 'SHARE SCORE', sc, 'normal', shareScore)
  button('lb-invite', R - side, by, side, bh, 'INVITE', sc, 'normal', invite)
  playRow({ x: L + side + gap, w: mid })
}

function resLine(y: number, str: string, sc: number, col: string) {
  T(str, view.cx, y, PX.fit(str, sc, view.aw - 32), col, { align: 'c' })
}

function gameOver(y: number, sc: number) {
  heading('GAME OVER', y, sc, view.ember, EMBER_D)
}

/** The height of `lettersBlock` for the same sizes and gaps. */
const lettersHeight = (ls: number, cs: number, gUL: number, gLU: number, gUD: number) =>
  10 * cs + gUL + 7 * ls + gLU + 6 + gUD

function lettersBlock(
  y: number,
  sp: number,
  ls: number,
  cs: number,
  gUL: number,
  gLU: number,
  gUD: number,
  mid = view.cx,
) {
  const { h, minU, amber, tx, colr } = view

  const ch = 5 * cs,
    yL = y + ch + gUL,
    yUn = yL + 7 * ls + gLU,
    yD = yUn + 6 + gUD,
    zw = sp - 8
  for (let i = 0; i < NAME_LENGTH; i++) {
    const lx = mid + (i - 1) * sp,
      sel = i === initials.cursor,
      zx = lx - zw / 2,
      upTop = Math.min(y - 6, yL - 1 - Math.max(minU, ch + gUL + 5)),
      dnTop = yD - gUD,
      dnH = Math.max(minU, ch + gUD + 8)
    const step = (d: number) => () => {
      initials = cycleLetter(selectLetter(initials, i), d)
      h.click()
    }
    const hu = mk('lb-up' + i, zx, upTop, zw, yL - upTop, step(1)),
      hd = mk('lb-down' + i, zx, dnTop, zw, dnH, step(-1))
    mk('lb-letter' + i, zx, yL, zw, dnTop - yL, () => {
      initials = selectLetter(initials, i)
      h.click()
    })
    const cw = 7 * cs,
      al = sel ? 1 : 0.5
    icon(sel || hu ? 'chevLit' : 'chevDim', lx - cw / 2, y, cs, false, hu ? 1 : al)
    icon(sel || hd ? 'chevLit' : 'chevDim', lx - cw / 2, yD, cs, true, hd ? 1 : al)
    if (!sel || blinkOn())
      T(String.fromCharCode(65 + initials.letters[i]!), lx, yL, ls, sel ? amber : tx, {
        align: 'c',
      })
    const lw = 5 * ls
    fill(lx - lw / 2, yUn + (sel ? 0 : 3), lw, sel ? 6 : 3, sel ? amber : colr.bd!)
  }
  return { end: yD + ch, yD }
}

function drawTable(
  L: number,
  R: number,
  y0: number,
  y1: number,
  sc: number,
  pad: number,
  rankR: number,
  nameX: number,
  dl: number,
) {
  const { cx, phone, colr, amber, dim, tx, dark } = view,
    status = statusFor(board),
    rows = status === 'ok' ? rowsFor(board!) : []
  if (status !== 'ok') {
    T(status === 'offline' ? 'LEADERBOARD UNAVAILABLE' : 'NO SCORES YET', cx, y0 + 12, 2, dim, {
      align: 'c',
    })
    return
  }
  const rh = Math.min(40, Math.floor((y1 - y0) / 11)),
    maxW = String(Math.max(...rows.map((r) => r.wave))),
    dr = PX.width(maxW, sc) + 3 * sc
  let hi = -1
  if (mine) hi = rows.findIndex((r) => r.name === mine!.name && r.wave === mine!.wave)
  rows.forEach((r, i) => {
    const y = y0 + i * rh,
      ty = y + Math.round((rh - 7 * sc) / 2)
    let col = colr[RANK_COLS[i]!]!,
      dc = colr.bd!
    if (i === hi) {
      const bx = L - pad,
        bw = R - L + 2 * pad
      if (blinkOn()) {
        fill(bx, y + 2, bw, rh - 4, amber)
        col = dark
        dc = dark
      } else {
        fill(bx, y + 2, bw, 3, amber)
        fill(bx, y + rh - 5, bw, 3, amber)
        fill(bx, y + 2, 3, rh - 4, amber)
        fill(bx + bw - 3, y + 2, 3, rh - 4, amber)
        col = amber
      }
      if (!phone) {
        const fy = y + Math.round((rh - 20) / 2)
        icon('flame', bx - 28, fy, 2)
        icon('flame', bx + bw + 12, fy, 2)
      }
    }
    T(ordinal(r.rank), L + rankR, ty, sc, col, { align: 'r' })
    T(r.name, L + nameX, ty, sc, col)
    dots(L + dl, R - dr, ty, sc, dc)
    T(String(r.wave), R, ty, sc, col, { align: 'r' })
  })
  const yy = y0 + rows.length * rh + 8
  if (!overActive) return
  if (mine && hi >= 0)
    T('NEW HIGH SCORE! ' + ordinal(hi + 1) + ' PLACE', cx, yy + 4, 2, amber, { align: 'c' })
  else if (!qualified) {
    fill(L, yy - 4, R - L, 2, colr.bd!)
    resLine(yy + 6, 'NOT IN THE TOP 10 · ' + wavesText(foot.wave).toUpperCase(), 2, tx)
  }
}

/** SAVE and SKIP, or SHARE and CANCEL in the share picker. */
function formButtons(x1: number, y1: number, x2: number, y2: number, w: number, hh: number) {
  const { sharing, psc } = foot
  if (sharing) {
    button('lb-save', x1, y1, w, hh, 'SHARE', psc, 'primary', confirmShare)
    button('lb-skip', x2, y2, w, hh, 'CANCEL', psc, 'quiet', cancelShare)
  } else {
    button('lb-save', x1, y1, w, hh, 'SAVE', psc, 'primary', () => void save())
    button('lb-skip', x2, y2, w, hh, 'SKIP', psc, 'quiet', skip)
  }
}

const formHead = () => (foot.sharing ? 'ENTER YOUR INITIALS' : 'YOU MADE THE TOP 10!')

const keysHint = () =>
  foot.sharing
    ? '↑↓ LETTER   ←→ MOVE   ENTER SHARE   ESC CANCEL'
    : '↑↓ LETTER   ←→ MOVE   ENTER SAVE   ESC SKIP'

// Letter size, chevron size and gaps, as `lettersBlock` takes them.
type Letters = readonly [number, number, number, number, number]

// The tightest letters, for the two-column form and the short upright one.
const TIGHT_LETTERS: Letters = [8, 4, 13, 10, 10]
const TIGHT_LETTERS_H = lettersHeight(...TIGHT_LETTERS)

/** The text and color of the line under the letters: an error, a share message or the save in progress. */
function noteLine(): [string, string] {
  const { colr, dim } = view,
    note = shareMsgNow()
  if (msg) return [msg.toUpperCase(), colr.red!]
  if (note) return [note.toUpperCase(), note === 'LINK COPIED' ? colr.ok! : colr.red!]
  return [sending ? 'SAVING' : '', dim]
}

/**
 * The game over screen with the initials form, for a top ten score or a share. Tier 1 tightens
 * tier 0. On a phone, tier 2 also moves PLAY AGAIN to the bottom and the share message under the
 * letters, tier 3 also tightens the letters, tier 4 also drops the result and the waves, and tier 5
 * also shrinks GAME OVER, the letters, the buttons and the margins.
 */
function entryPlan(t: number): Plan {
  const { h, top0, cx, aw, left, phone, colr, amber, dim, tx, ember } = view,
    { sharing, wave } = foot
  const tiny = t > 4,
    bh = tiny ? Math.max(36, view.minU) : foot.bh,
    g = t ? 0.55 : 1,
    G = (n: number) => Math.round(n * g),
    ops: (() => void)[] = []
  // Under 342 units the line takes nearly the whole width, and room for two where the longest message needs them.
  const lineW = t > 1 && aw < 342 ? aw - 2 : aw - 32,
    two = t > 1 && PX.width('TOO MANY TRIES. WAIT A MINUTE.', 2) > lineW
  let y = top0 + (tiny ? 6 : t ? 12 : phone ? 44 : 48)
  const put = (hgt: number, gap: number, f: (y: number) => void) => {
    const yy = y
    ops.push(() => f(yy))
    y += hgt + gap
  }
  // From tier 2 the letters close up on a narrow screen.
  const sp = t > 1 ? Math.min(90, Math.floor(aw / 3)) : phone ? (t ? 90 : 100) : t ? 90 : 110,
    ls = phone ? (t ? 8 : 10) : t ? 8 : 12,
    cs = t ? 4 : 5,
    wv = phone ? (t ? 3 : 4) : t ? 4 : 5
  if (phone && !t) {
    put(63, 17, (yy) => T('GAME', cx, yy, 9, ember, { align: 'c', shadow: EMBER_D }))
    put(63, 27, (yy) => T('OVER', cx, yy, 9, ember, { align: 'c', shadow: EMBER_D }))
  } else {
    const sc = tiny ? 4 : phone ? 6 : t ? 8 : 14
    put(7 * sc, tiny && two ? 5 : G(phone ? 20 : 30), (yy) => gameOver(yy, sc))
  }
  if (t < 4) {
    put(14, G(8), (yy) => resLine(yy, result, 2, dim))
    put(7 * wv, G(phone ? 20 : 23), (yy) =>
      T(wavesText(wave).toUpperCase(), cx, yy, wv, amber, { align: 'c' }),
    )
  }
  const head = formHead(),
    headCol = sharing ? tx : colr.ok!
  put(phone ? 14 : 21, tiny ? (two ? 6 : 8) : t > 2 ? 14 : G(phone ? 14 : 17), (yy) =>
    phone ? resLine(yy, head, 2, headCol) : T(head, cx, yy, 3, headCol, { align: 'c' }),
  )
  if (!phone && !sharing)
    put(14, G(22), (yy) => T('ENTER YOUR INITIALS', cx, yy, 2, dim, { align: 'c' }))
  let block = { end: 0, yD: 0 }
  const letters: Letters = tiny
    ? [6, 4, 13, 10, 10]
    : t > 2
      ? TIGHT_LETTERS
      : phone
        ? [ls, cs, 25, 6, 26]
        : [ls, cs, 13, 10, 10]
  put(lettersHeight(...letters), G(phone ? 37 : 23) + (two ? 14 : 0), (yy) => {
    block = lettersBlock(yy, sp, ...letters)
    const [str, col] =
      t > 1 ? noteLine() : [msg || (sending ? 'Saving' : ''), msg ? colr.red! : dim]
    if (!str) return
    const at = block.end + G(phone ? 8 : 6)
    ;(two ? wrap(str, lineW) : [str.toUpperCase()]).forEach((l, i) =>
      T(l, cx, at - (two ? 2 : 0) + i * 16, PX.fit(l, 2, lineW), col, { align: 'c' }),
    )
  })
  const sw = phone ? Math.floor((aw - 40) / 2) : 140
  put(bh, tiny ? 8 : G(24), (yy) => {
    const x1 = phone ? Math.round(left + 16) : cx - 150,
      x2 = phone ? Math.round(left + 24 + sw) : cx + 10
    formButtons(x1, yy, x2, yy, sw, bh)
  })
  if (!h.touch && !phone) put(14, 0, (yy) => T(keysHint(), cx, yy, 2, dim, { align: 'c' }))
  // Tiers 2 and up put PLAY AGAIN at the bottom, without the message `playRow` draws above it.
  const playY = Math.floor(view.bot) - (tiny ? 6 : 10) - bh
  return {
    end: y,
    ok: y <= (t > 1 ? playY : foot.bottomTop),
    draw: () => {
      // One label scale for the three buttons, lowered where CANCEL would not fit its own.
      if (t > 1) foot.psc = PX.fit('CANCEL', foot.psc, sw - 6)
      ops.forEach((f) => f())
      if (t < 2) return playRow()
      button('lb-play', foot.px, playY, foot.pw, bh, 'PLAY AGAIN', foot.psc, 'normal', restart)
    },
  }
}

/** `str` on one line where it fits at scale 2, else broken at the space nearest the middle. */
function wrap(str: string, w: number) {
  if (PX.width(str, 2) <= w) return [str]
  const off = (i: number) => Math.abs(i - str.length / 2)
  let at = -1
  for (let i = str.indexOf(' '); i >= 0; i = str.indexOf(' ', i + 1))
    if (at < 0 || off(i) < off(at)) at = i
  return at < 0 ? [str] : [str.slice(0, at), str.slice(at + 1)]
}

/** The line under the two-column letters: an error, a share message or the save in progress. */
function formNote(y: number, mid: number, w: number) {
  const [str, col] = noteLine()
  if (!str) return
  wrap(str, w).forEach((l, i) => T(l, mid, y + i * 16, PX.fit(l, 2, w), col, { align: 'c' }))
}

/**
 * The text and letters of the two-column initials form. Tier 0 has every line, tier 1 drops the
 * second heading and the key hint, and tier 2 also drops the result and the waves.
 */
function entryColumn(tier: number, mid: number, w: number, onLetters: (y: number) => void): Column {
  const { h, colr, amber, dim, tx, ember } = view,
    { sharing, wave } = foot,
    full = tier === 0,
    parts: Column['parts'] = []
  const line = (str: string, sc: number, gap: number, col: string, shadow?: string) => {
    const s = PX.fit(str, sc, w)
    parts.push([7 * s, gap, (y) => T(str, mid, y, s, col, { align: 'c', shadow })])
  }
  line('GAME OVER', 6, tier < 2 ? 12 : 18, ember, EMBER_D)
  if (tier < 2) {
    line(result, 2, 8, dim)
    line(wavesText(wave).toUpperCase(), 4, 14, amber)
  }
  // A narrow column breaks the heading in two and keeps it at scale 2.
  const head = wrap(formHead(), w),
    headSc = head.length > 1 ? 2 : 3,
    enter = 'ENTER YOUR INITIALS'
  head.forEach((l, i) => {
    const gap = i < head.length - 1 ? 4 : full ? 10 : 18
    line(l, headSc, gap, sharing ? tx : colr.ok!)
  })
  if (full && !sharing && PX.width(enter, 2) <= w) line(enter, 2, 16, dim)
  parts.push([
    TIGHT_LETTERS_H,
    6,
    (y) => {
      onLetters(y)
      lettersBlock(y, Math.min(90, Math.floor(w / 3)), ...TIGHT_LETTERS, mid)
    },
  ])
  // Room for the longest message, so that showing one moves nothing.
  const noteH = PX.width('TOO MANY TRIES. WAIT A MINUTE.', 2) <= w ? 14 : 30,
    hint = full && !h.touch && PX.width(keysHint(), 2) <= w
  parts.push([noteH, hint ? 12 : 0, (y) => formNote(y, mid, w)])
  if (hint) line(keysHint(), 2, 0, dim)
  return { total: parts.reduce((n, p) => n + p[0] + p[1], 0), parts }
}

/** The initials form on a short, wide window: letters on the left, buttons on the right. */
function drawEntryWide() {
  const { top0, bot, cx, aw, minU } = view,
    { bh } = foot,
    // the buttons narrow where three letter targets would not fit beside them
    bw = Math.min(200, aw - 60 - 3 * (Math.max(44, minU) + 8)),
    LW = aw - 32 - bw - 28,
    gl = Math.round(cx - (aw - 32) / 2),
    rx = gl + LW + 28
  let lettersY = 0
  const column = (tier: number) => entryColumn(tier, gl + LW / 2, LW, (y) => (lettersY = y))
  drawColumn(column, bot - top0, 6)
  // PLAY AGAIN sits further from SKIP than SKIP from SAVE.
  const skipY = bh + 12,
    playY = skipY + bh + 24,
    mid = lettersY + TIGHT_LETTERS_H / 2,
    y = Math.round(Math.max(top0 + 8, Math.min(bot - 8 - playY - bh, mid - (playY + bh) / 2)))
  foot.psc = PX.fit('PLAY AGAIN', 3, bw - 12)
  formButtons(rx, y, rx, y + skipY, bw, bh)
  button('lb-play', rx, y + playY, bw, bh, 'PLAY AGAIN', foot.psc, 'normal', restart)
}

/** The table, under GAME OVER when a run just ended. */
function boardPlan(t: number): Plan {
  const { top0, bot, cx, aw, phone, amber, dim, tx } = view,
    { shareRow, wave, bh, byBase, bottomBase } = foot
  const ops: (() => void)[] = [],
    rowGap = t ? 8 : 12,
    compact = t === 2,
    shift = shareRow && !phone ? bh + rowGap : 0
  foot.by = compact ? Math.floor(bot) - 10 - bh : byBase - shift
  foot.bottomTop = compact ? foot.by - 28 : bottomBase - shift
  let y = top0 + (overActive ? (t ? 12 : phone ? 28 : 36) : phone ? 28 : 36)
  const put = (hgt: number, gap: number, f: (y: number) => void) => {
    const yy = y
    ops.push(() => f(yy))
    y += hgt + gap
  }
  const g = t ? 0.5 : 1,
    G = (n: number) => Math.round(n * g)
  if (overActive) {
    const gs = phone ? (t ? 5 : 6) : compact ? 4 : t ? 6 : 10
    put(7 * gs, G(phone ? 22 : 24), (yy) => gameOver(yy, gs))
    if (phone) {
      put(14, G(8), (yy) => resLine(yy, result, 2, tx))
      put(21, G(17), (yy) => T(wavesText(wave).toUpperCase(), cx, yy, 3, amber, { align: 'c' }))
    } else
      put(14, G(18), (yy) => resLine(yy, result + ' · ' + wavesText(wave).toUpperCase(), 2, tx))
  }
  const hs = phone ? 3 : t ? 3 : 4,
    fs = phone ? 2 : t ? 2 : 3,
    title = 'LEADERBOARD',
    half = Math.min(phone ? 170 : 240, Math.floor((aw - 24) / 2)),
    L = cx - half,
    R = cx + half,
    rankR = phone ? 70 : 80,
    nameX = phone ? 90 : 110,
    dl = phone ? 155 : 180
  if (!compact)
    put(7 * hs, G(phone ? 17 : 20), (yy) => {
      const w = PX.width(title, hs),
        fy = yy + Math.round((7 * hs - 10 * fs) / 2),
        fg = phone ? 8 : 14
      T(title, cx, yy, hs, amber, { align: 'c', shadow: EMBER_D })
      flames(w, fy, fs, fg)
    })
  put(14, phone ? 6 : 8, (yy) => {
    T('RANK', L + rankR, yy, 2, dim, { align: 'r' })
    T('NAME', L + nameX, yy, 2, dim)
    T('WAVES', R, yy, 2, dim, { align: 'r' })
  })
  const y0 = y,
    rh = Math.min(40, Math.floor((foot.bottomTop - y0) / 11)),
    sc = rh >= 26 ? 3 : 2
  ops.push(() => drawTable(L, R, y0, foot.bottomTop, sc, phone ? 12 : 20, rankR, nameX, dl))
  return {
    end: y0 + rh * 11,
    ok: rh >= 26,
    draw: () => {
      ops.forEach((f) => f())
      if (compact) shareRowCompact(L, R)
      else {
        playRow()
        if (shareRow) shareButtons(foot.by + bh + rowGap, bh, L, R)
      }
    },
  }
}
