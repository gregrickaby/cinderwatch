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
import { PX } from './pixelfont'
import { sendShare } from './share'
import type { PlateOpts, PxOpts, UiRect } from './types'
import { sat } from './util'

export interface HudDraw {
  c: CanvasRenderingContext2D
  s: number
  W: number
  H: number
  safe: number[]
  touch: boolean
  dpr: number
  colr: Record<string, string>
  plate: (x: number, y: number, w: number, h: number, o?: PlateOpts) => void
  text: (str: string, x: number, y: number, col?: string, o?: PxOpts) => void
  tw: (str: string) => number
  over: (x: number, y: number, w: number, h: number) => boolean
  click: () => void
}

type Mode = 'none' | 'entry' | 'share' | 'board'

export const FADE_START = 2
export const SCREEN_AT = 3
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
  return mode !== 'none' || overActive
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

export function openBoard() {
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

function shareScore() {
  if (!shareButtonsUp() || shareBusy) return
  if (savedName) {
    startShare(shareText(formWave), challengeLink(savedName, formWave))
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
  startShare(shareText(formWave), challengeLink(checked.name, formWave))
}

function cancelShare() {
  msg = ''
  mode = 'board'
}

export function handleModalKey(key: string, modifier = false): boolean {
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

type Kind = 'primary' | 'normal' | 'quiet'

interface Plan {
  end: number
  ok: boolean
  draw: () => void
}

export function drawModal(h: HudDraw): UiRect[] | null {
  if (mode === 'none' && !overActive) return null
  sound = h.click
  const { c, W, H } = h,
    colr = h.colr as Record<string, string>,
    amber = colr.amber!,
    dim = colr.dim!,
    tx = colr.tx!,
    ember = colr.ember!,
    dark = colr.dark!,
    a = overActive ? FADE_ALPHA * sat(fadeT - FADE_START) : 0.9
  c.clearRect(0, 0, W, H)
  c.fillStyle = 'rgba(9,11,17,' + a + ')'
  c.fillRect(0, 0, W, H)
  const backdrop: UiRect = { id: 'lb-backdrop', x: 0, y: 0, w: W, h: H, fn: () => {}, hud: true }
  if (mode === 'none') return [backdrop]

  const k = Math.max(1, Math.round(h.dpr)),
    [iL, iT, iR, iB] = h.safe as [number, number, number, number],
    left = iL / k,
    right = (W - iR) / k,
    top0 = iT / k,
    bot = (H - iB) / k,
    cx = Math.round((left + right) / 2),
    aw = right - left,
    phone = aw < 600,
    minU = h.touch ? Math.ceil((44 * h.dpr) / k) : 0,
    rects: UiRect[] = [],
    X = (n: number) => Math.round(n * k)
  const T = (str: string, x: number, y: number, sc: number, col: string, o: PxOpts = {}) =>
    PX.text(c, str, X(x), X(y), sc * k, col, o)
  const fill = (x: number, y: number, w: number, hh: number, col: string) => {
    c.fillStyle = col
    c.fillRect(X(x), X(y), X(w), X(hh))
  }
  const mw = (str: string, sc: number) => PX.measure(str) * sc
  const fit = (str: string, sc: number, max: number) => {
    while (sc > 1 && mw(str, sc) > max) sc--
    return sc
  }
  const icon = (name: string, x: number, y: number, sc: number, flip = false, al = 1) => {
    const ih = (PX.iconSize(name)[1] ?? 0) * sc * k,
      iy = X(y)
    c.save()
    if (flip) {
      c.translate(0, 2 * iy + ih)
      c.scale(1, -1)
    }
    PX.icon(c, name, X(x), iy, sc * k, al)
    c.restore()
  }
  const mk = (id: string, x: number, y: number, w: number, hh: number, fn: () => void) => {
    const r = { x: X(x), y: X(y), w: X(w), h: X(hh) },
      hot = h.over(r.x, r.y, r.w, r.h)
    rects.push({ id, ...r, hot, fn, hud: true })
    return hot
  }
  const box = (x: number, y: number, w: number, hh: number, bd: string, bg: string) => {
    fill(x + 2, y + 2, w - 4, hh - 4, bg)
    fill(x + 2, y, w - 4, 2, bd)
    fill(x + 2, y + hh - 2, w - 4, 2, bd)
    fill(x, y + 2, 2, hh - 4, bd)
    fill(x + w - 2, y + 2, 2, hh - 4, bd)
  }
  const button = (
    id: string,
    x: number,
    y: number,
    w: number,
    hh: number,
    label: string,
    sc: number,
    kind: Kind,
    fn: () => void,
  ) => {
    const hot = mk(id, x, y, w, hh, () => {
      h.click()
      fn()
    })
    const bd = kind === 'primary' ? YEL : kind === 'normal' ? amber : colr.bd!,
      bg = hot ? (kind === 'primary' ? YEL : BTN_HOT) : kind === 'primary' ? amber : BTN_BG,
      col = kind === 'primary' ? dark : kind === 'normal' ? tx : dim
    box(x, y, w, hh, bd, bg)
    T(label, x + w / 2, y + (hh - 7 * sc) / 2, sc, col, { align: 'c' })
  }
  const pick = (build: (t: number) => Plan, last = 1) => {
    let p = build(0)
    for (let t = 1; t <= last && !p.ok; t++) p = build(t)
    p.draw()
  }

  const sharing = mode === 'share',
    entry = mode === 'entry' || sharing,
    shareRow = shareButtonsUp(),
    wave = formWave,
    bh = Math.max(phone ? 48 : 40, minU),
    byBase = phone ? bot - 20 - bh - 56 : Math.floor(bot) - 28 - bh,
    px = phone ? Math.round(left + 16) : cx - 110,
    pw = phone ? Math.round(aw - 32) : 220,
    psc = phone ? 3 : 2
  const bottomBase = entry ? byBase - (phone ? 16 : 20) : byBase - (phone ? 40 : 57)
  let by = byBase,
    bottomTop = bottomBase
  const play = (compact?: { x: number; w: number }) => {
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
      const sc = phone ? 2 : 3,
        t = 'LIGHT THE BEACON',
        w = mw(t, sc),
        y = by - (phone ? 26 : 41),
        fy = y - Math.round(1.5 * sc)
      T(t, cx, y, sc, ember, { align: 'c', shadow: EMBER_D })
      icon('flame', cx - w / 2 - 12 - 8 * sc, fy, sc)
      icon('flame', cx + w / 2 + 12, fy, sc)
    }
  }
  const shareButtons = (y: number, hh: number, L: number, R: number) => {
    const gap = 10,
      bw = Math.floor((R - L - gap) / 2),
      sc = Math.min(fit('SHARE SCORE', psc, bw - 12), fit('INVITE', psc, bw - 12))
    button('lb-share', L, y, bw, hh, 'SHARE SCORE', sc, 'normal', shareScore)
    button('lb-invite', R - bw, y, bw, hh, 'INVITE', sc, 'normal', invite)
  }
  const shareRowCompact = (L: number, R: number) => {
    const gap = 10,
      side = Math.floor((R - L - gap * 2) * 0.33),
      mid = R - L - gap * 2 - side * 2,
      sc = Math.min(fit('SHARE SCORE', psc, side - 12), fit('INVITE', psc, side - 12))
    button('lb-share', L, by, side, bh, 'SHARE SCORE', sc, 'normal', shareScore)
    button('lb-invite', R - side, by, side, bh, 'INVITE', sc, 'normal', invite)
    play({ x: L + side + gap, w: mid })
  }
  const resLine = (y: number, str: string, sc: number, col: string) =>
    T(str, cx, y, fit(str, sc, aw - 32), col, { align: 'c' })
  const gameOver = (y: number, sc: number) =>
    T('GAME OVER', cx, y, fit('GAME OVER', sc, aw - 24), ember, { align: 'c', shadow: EMBER_D })

  const lettersBlock = (
    y: number,
    sp: number,
    ls: number,
    cs: number,
    gUL: number,
    gLU: number,
    gUD: number,
  ) => {
    const ch = 5 * cs,
      yL = y + ch + gUL,
      yUn = yL + 7 * ls + gLU,
      yD = yUn + 6 + gUD,
      zw = sp - 8
    for (let i = 0; i < NAME_LENGTH; i++) {
      const lx = cx + (i - 1) * sp,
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

  const drawTable = (
    L: number,
    R: number,
    y0: number,
    y1: number,
    sc: number,
    pad: number,
    rankR: number,
    nameX: number,
    dl: number,
  ) => {
    const status = statusFor(board),
      rows = status === 'ok' ? rowsFor(board!) : []
    if (status !== 'ok') {
      T(status === 'offline' ? 'LEADERBOARD UNAVAILABLE' : 'NO SCORES YET', cx, y0 + 12, 2, dim, {
        align: 'c',
      })
      return
    }
    const rh = Math.min(40, Math.floor((y1 - y0) / 11)),
      maxW = String(Math.max(...rows.map((r) => r.wave))),
      dr = mw(maxW, sc) + 3 * sc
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
      for (let dx = L + dl; dx < R - dr; dx += 3 * sc) fill(dx, ty + 6 * sc, sc, sc, dc)
      T(String(r.wave), R, ty, sc, col, { align: 'r' })
    })
    const yy = y0 + rows.length * rh + 8
    if (!overActive) return
    if (mine && hi >= 0)
      T('NEW HIGH SCORE! ' + ordinal(hi + 1) + ' PLACE', cx, yy + 4, 2, amber, { align: 'c' })
    else if (!qualified) {
      fill(L, yy - 4, R - L, 2, colr.bd!)
      resLine(yy + 6, 'NOT IN THE TOP 10 · YOUR WAVE ' + wave, 2, tx)
    }
  }

  if (entry) {
    const buildEntry = (t: number): Plan => {
      const g = t ? 0.55 : 1,
        G = (n: number) => Math.round(n * g),
        ops: (() => void)[] = []
      let y = top0 + (t ? 12 : phone ? 44 : 48)
      const put = (hgt: number, gap: number, f: (y: number) => void) => {
        const yy = y
        ops.push(() => f(yy))
        y += hgt + gap
      }
      const sp = phone ? (t ? 90 : 100) : t ? 90 : 110,
        ls = phone ? (t ? 8 : 10) : t ? 8 : 12,
        cs = t ? 4 : 5,
        wv = phone ? (t ? 3 : 4) : t ? 4 : 5
      if (phone && !t) {
        put(63, 17, (yy) => T('GAME', cx, yy, 9, ember, { align: 'c', shadow: EMBER_D }))
        put(63, 27, (yy) => T('OVER', cx, yy, 9, ember, { align: 'c', shadow: EMBER_D }))
      } else
        put(7 * (phone ? 6 : t ? 8 : 14), G(phone ? 20 : 30), (yy) =>
          gameOver(yy, phone ? 6 : t ? 8 : 14),
        )
      put(14, G(8), (yy) => resLine(yy, result, 2, dim))
      put(7 * wv, G(phone ? 20 : 23), (yy) => T('WAVE ' + wave, cx, yy, wv, amber, { align: 'c' }))
      const head = sharing ? 'ENTER YOUR INITIALS' : 'YOU MADE THE TOP 10!',
        headCol = sharing ? tx : colr.ok!
      put(phone ? 14 : 21, G(phone ? 14 : 17), (yy) =>
        phone ? resLine(yy, head, 2, headCol) : T(head, cx, yy, 3, headCol, { align: 'c' }),
      )
      if (!phone && !sharing)
        put(14, G(22), (yy) => T('ENTER YOUR INITIALS', cx, yy, 2, dim, { align: 'c' }))
      let block = { end: 0, yD: 0 }
      const hgt =
        5 * cs + (phone ? 25 : 13) + 7 * ls + (phone ? 6 : 10) + 6 + (phone ? 26 : 10) + 5 * cs
      put(hgt, G(phone ? 37 : 23), (yy) => {
        block = lettersBlock(yy, sp, ls, cs, phone ? 25 : 13, phone ? 6 : 10, phone ? 26 : 10)
        const m = msg || (sending ? 'Saving' : '')
        if (m) resLine(block.end + G(phone ? 8 : 6), m.toUpperCase(), 2, msg ? colr.red! : dim)
      })
      const sw = phone ? Math.floor((aw - 40) / 2) : 140
      put(bh, G(24), (yy) => {
        const x1 = phone ? Math.round(left + 16) : cx - 150,
          x2 = phone ? Math.round(left + 24 + sw) : cx + 10
        if (sharing) {
          button('lb-save', x1, yy, sw, bh, 'SHARE', psc, 'primary', confirmShare)
          button('lb-skip', x2, yy, sw, bh, 'CANCEL', psc, 'quiet', cancelShare)
        } else {
          button('lb-save', x1, yy, sw, bh, 'SAVE', psc, 'primary', () => void save())
          button('lb-skip', x2, yy, sw, bh, 'SKIP', psc, 'quiet', skip)
        }
      })
      if (!h.touch && !phone)
        put(14, 0, (yy) =>
          T(
            sharing
              ? '↑↓ LETTER   ←→ MOVE   ENTER SHARE   ESC CANCEL'
              : '↑↓ LETTER   ←→ MOVE   ENTER SAVE   ESC SKIP',
            cx,
            yy,
            2,
            dim,
            { align: 'c' },
          ),
        )
      return {
        end: y,
        ok: y <= bottomTop,
        draw: () => {
          ops.forEach((f) => f())
          play()
        },
      }
    }
    pick(buildEntry)
  } else {
    const buildBoard = (t: number): Plan => {
      const ops: (() => void)[] = [],
        rowGap = t ? 8 : 12,
        compact = t === 2,
        shift = shareRow && !phone ? bh + rowGap : 0
      by = compact ? Math.floor(bot) - 10 - bh : byBase - shift
      bottomTop = compact ? by - 28 : bottomBase - shift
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
          put(21, G(17), (yy) => T('WAVE ' + wave, cx, yy, 3, amber, { align: 'c' }))
        } else put(14, G(18), (yy) => resLine(yy, result + ' · WAVE ' + wave, 2, tx))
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
          const w = mw(title, hs),
            fy = yy + Math.round((7 * hs - 10 * fs) / 2),
            fg = phone ? 8 : 14
          T(title, cx, yy, hs, amber, { align: 'c', shadow: EMBER_D })
          icon('flame', cx - w / 2 - fg - 8 * fs, fy, fs)
          icon('flame', cx + w / 2 + fg, fy, fs)
        })
      put(14, phone ? 6 : 8, (yy) => {
        T('RANK', L + rankR, yy, 2, dim, { align: 'r' })
        T('NAME', L + nameX, yy, 2, dim)
        T('WAVE', R, yy, 2, dim, { align: 'r' })
      })
      const y0 = y,
        rh = Math.min(40, Math.floor((bottomTop - y0) / 11)),
        sc = rh >= 26 ? 3 : 2
      ops.push(() => drawTable(L, R, y0, bottomTop, sc, phone ? 12 : 20, rankR, nameX, dl))
      return {
        end: y0 + rh * 11,
        ok: rh >= 26,
        draw: () => {
          ops.forEach((f) => f())
          if (compact) shareRowCompact(L, R)
          else {
            play()
            if (shareRow) shareButtons(by + bh + rowGap, bh, L, R)
          }
        },
      }
    }
    pick(buildBoard, shareRow && !phone ? 2 : 1)
  }
  rects.push(backdrop)
  return rects
}
