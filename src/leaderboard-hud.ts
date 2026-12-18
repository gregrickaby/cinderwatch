import {
  NAME_LENGTH,
  fetchBoard,
  makesTopTen,
  postScore,
  validateName,
  type Entry,
} from './leaderboard'
import { rowsFor, statusFor } from './leaderboard-rows'
import { cycleLetter, initialsName, moveCursor, newInitials, selectLetter } from './initials'
import { PX } from './pixelfont'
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

type Mode = 'none' | 'entry' | 'board'

export const FADE_START = 2
export const SCREEN_AT = 3
const FADE_ALPHA = 0.85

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

export function lbState() {
  return {
    mode,
    over: overActive,
    screen: screenShown,
    name: initialsName(initials),
    cursor: initials.cursor,
    msg,
    sending,
    blink: blinkOn(),
    rows: board ? rowsFor(board) : null,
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
  if (board && makesTopTen(board, formWave)) {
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
  const res = await postScore(checked.name, formWave)
  sending = false
  if (!res.ok) {
    msg = res.reason
    return
  }
  board = res.board
  mine = { name: checked.name, wave: formWave }
  mode = 'board'
}

function skip() {
  mine = null
  mode = 'board'
}

export function handleModalKey(key: string): boolean {
  if (mode === 'board') {
    if (overActive) {
      if (key === 'Enter' || key === ' ') {
        sound()
        restart()
      }
    } else if (key === 'Escape' || key === 'Enter' || key === ' ') {
      sound()
      closeModal()
    }
    return true
  }
  if (mode !== 'entry') return true
  if (key === 'ArrowUp') initials = cycleLetter(initials, 1)
  else if (key === 'ArrowDown') initials = cycleLetter(initials, -1)
  else if (key === 'ArrowLeft') initials = moveCursor(initials, -1)
  else if (key === 'ArrowRight') initials = moveCursor(initials, 1)
  else if (key === 'Enter') void save()
  else if (key === 'Escape') skip()
  else return true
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

function arrow(
  h: HudDraw,
  cx: number,
  y: number,
  w: number,
  rows: number,
  up: boolean,
  col: string,
) {
  const s = h.s,
    step = 2 * s
  h.c.fillStyle = col
  for (let i = 0; i < rows; i++) {
    const rw = Math.max(2 * s, Math.round((w * (i + 1)) / rows)),
      row = up ? i : rows - 1 - i
    h.c.fillRect(Math.round(cx - rw / 2), y + row * step, rw, step)
  }
}

interface Block {
  w: number
  h: number
  draw: (cx: number, y: number) => void
}

export function drawModal(h: HudDraw): UiRect[] | null {
  if (mode === 'none' && !overActive) return null
  sound = h.click
  const { c, s, W, H } = h,
    colr = h.colr as Record<string, string>,
    amber = colr.amber!,
    dim = colr.dim!,
    tx = colr.tx!,
    ember = colr.ember!,
    bdHi = colr.bdHi!,
    bg2 = colr.bg2!,
    pad = 5 * s,
    LH = PX.LINE * s,
    hB = LH + pad * 2 - s,
    rects: UiRect[] = [],
    [iL, iT, iR, iB] = h.safe as [number, number, number, number]
  const backdrop: UiRect = { id: 'lb-backdrop', x: 0, y: 0, w: W, h: H, fn: () => {}, hud: true }
  const a = overActive ? FADE_ALPHA * sat(fadeT - FADE_START) : 0.6
  c.fillStyle = 'rgba(2,3,8,' + a + ')'
  c.fillRect(0, 0, W, H)
  if (mode === 'none') return [backdrop]

  const availW = W - iL - iR - 8 * s,
    availH = H - iT - iB - 8 * s
  const mk = (id: string, x: number, y: number, w: number, bh: number, fn: () => void) => {
    const hot = h.over(x, y, w, bh)
    rects.push({ id, x, y, w, h: bh, hot, fn, hud: true })
    return hot
  }
  const fit = (str: string, sc: number) => {
    while (sc > s && PX.measure(str) * sc + pad * 4 > availW) sc--
    return sc
  }
  const blocks: Block[] = []
  const gap = (n: number) => blocks.push({ w: 0, h: n * s, draw: () => {} })
  const big = (str: string, sc: number, col: string) => {
    sc = fit(str, sc)
    blocks.push({
      w: PX.measure(str) * sc,
      h: PX.LINE * sc,
      draw: (cx, y) => PX.text(c, str, cx, y, sc, col, { align: 'c' }),
    })
  }
  const line = (str: string, col: string) =>
    blocks.push({ w: h.tw(str), h: LH, draw: (cx, y) => h.text(str, cx, y, col, { align: 'c' }) })
  const buttons = (list: [string, string, () => void, boolean][]) => {
    const per = Math.max(...list.map((b) => h.tw(b[1]))) + pad * 4
    if (list.length > 1 && list.length * per + (list.length - 1) * 4 * s + pad * 4 > availW) {
      list.forEach((b, k) => {
        if (k) gap(2)
        buttons([b])
      })
      return
    }
    const bw = Math.max(...list.map((b) => h.tw(b[1]))) + pad * 4,
      n = list.length
    blocks.push({
      w: n * bw + (n - 1) * 4 * s,
      h: hB,
      draw: (cx, y) => {
        list.forEach(([id, label, fn, primary], k) => {
          const x = Math.round(cx - (n * bw + (n - 1) * 4 * s) / 2 + k * (bw + 4 * s)),
            hot = mk(id, x, y, bw, hB, () => {
              h.click()
              fn()
            })
          h.plate(x, y, bw, hB, hot ? { bd: bdHi, bg: bg2 } : primary ? { bd: bdHi } : {})
          h.text(label, x + Math.round((bw - h.tw(label)) / 2), y + pad - s, primary ? amber : tx)
        })
      },
    })
  }

  if (overActive) {
    big('GAME OVER', 4 * s, ember)
    gap(3)
    line(result, dim)
    gap(2)
    big('Wave ' + formWave, 3 * s, amber)
    gap(4)
  }
  if (mode === 'entry') {
    big('You made the top 10', 2 * s, '#ffd9a8')
    gap(3)
    const minHit = h.touch ? Math.ceil(44 * h.dpr) : 0,
      bs = 3 * s,
      cw = Math.max(5 * bs + 8 * s, minHit),
      ch = Math.max(PX.CAP * bs + 6 * s, minHit),
      cgap = h.touch ? 0 : 3 * s,
      aw = cw - 2 * s,
      arows = Math.max(2, Math.floor(aw / (4 * s))),
      az = Math.max((arows * 2 + 5) * s, minHit),
      rowW = NAME_LENGTH * cw + (NAME_LENGTH - 1) * cgap
    blocks.push({
      w: rowW,
      h: az * 2 + ch,
      draw: (cx, y) => {
        const x0 = Math.round(cx - rowW / 2)
        for (let i = 0; i < NAME_LENGTH; i++) {
          const x = x0 + i * (cw + cgap),
            mid = x + cw / 2,
            on = i === initials.cursor,
            col = on ? amber : dim,
            lit = on ? (blinkOn() ? amber : dim) : tx
          const step = (d: number) => () => {
            initials = cycleLetter(selectLetter(initials, i), d)
            h.click()
          }
          const hu = mk('lb-up' + i, x, y, cw, az, step(1))
          const hd = mk('lb-down' + i, x, y + az + ch, cw, az, step(-1))
          const hl = mk('lb-letter' + i, x, y + az, cw, ch, () => {
            initials = selectLetter(initials, i)
            h.click()
          })
          arrow(h, mid, y + Math.round((az - arows * 2 * s) / 2), aw, arows, true, hu ? ember : col)
          h.plate(x, y + az, cw, ch, on ? { bd: bdHi, bg: bg2 } : hl ? { bd: '#8a6a3a' } : {})
          const letter = String.fromCharCode(65 + initials.letters[i]!)
          PX.text(
            c,
            letter,
            Math.round(mid - (PX.measure(letter) * bs) / 2),
            y + az + Math.round((ch - PX.CAP * bs) / 2),
            bs,
            lit,
          )
          arrow(
            h,
            mid,
            y + az + ch + Math.round((az - arows * 2 * s) / 2),
            aw,
            arows,
            false,
            hd ? ember : col,
          )
        }
      },
    })
    gap(3)
    blocks.push({
      w: h.tw('That name is not allowed.'),
      h: LH,
      draw: (cx, y) => h.text(msg || (sending ? 'Saving' : ''), cx, y, colr.red!, { align: 'c' }),
    })
    gap(3)
    buttons([
      ['lb-save', 'Save', () => void save(), true],
      ['lb-skip', 'Skip', skip, false],
    ])
    gap(3)
    const hints = h.touch
      ? ['Tap the arrows to pick letters']
      : ['Up and Down pick a letter', 'Left and Right move', 'Enter saves, Escape skips']
    for (const l of hints) line(l, dim)
  } else {
    if (!overActive) {
      big('Leaderboard', 2 * s, '#ffd9a8')
      gap(4)
    } else {
      big('Leaderboard', s * 2, '#ffd9a8')
      gap(3)
    }
    const status = statusFor(board),
      rows = status === 'ok' ? rowsFor(board!) : [],
      rankW = h.tw('00'),
      nameW = h.tw('AAA'),
      waveW = h.tw('Wave 000'),
      colGap = 6 * s,
      rowW = rankW + colGap + nameW + colGap * 2 + waveW,
      step = LH + 2 * s
    if (status !== 'ok')
      line(status === 'offline' ? 'Leaderboard unavailable' : 'No scores yet.', dim)
    else
      blocks.push({
        w: rowW,
        h: step * rows.length - 2 * s,
        draw: (cx, y) => {
          const x0 = Math.round(cx - rowW / 2)
          let hit = false
          for (const r of rows) {
            const you = !hit && !!mine && r.name === mine.name && r.wave === mine.wave && blinkOn()
            if (you) hit = true
            h.text(String(r.rank), x0 + rankW - h.tw(String(r.rank)), y, you ? amber : dim)
            h.text(r.name, x0 + rankW + colGap, y, you ? amber : tx)
            h.text('Wave ' + r.wave, x0 + rowW - h.tw('Wave ' + r.wave), y, amber)
            y += step
          }
        },
      })
    gap(4)
    if (overActive) buttons([['lb-play', 'Play again', restart, true]])
    else buttons([['lb-close', 'Close', closeModal, true]])
    if (overActive && !h.touch) {
      gap(3)
      line('Enter or Space plays again', dim)
    }
  }

  let w = 0,
    hh = pad * 2
  for (const b of blocks) {
    w = Math.max(w, b.w)
    hh += b.h
  }
  w = Math.round(Math.min(w + pad * 4, availW))
  const cx = Math.round((iL + W - iR) / 2),
    px = Math.round(cx - w / 2),
    py = Math.max(iT + 4 * s, Math.round((iT + H - iB) / 2 - Math.min(hh, availH) / 2))
  h.plate(px, py, w, hh, { bd: bdHi })
  let y = py + pad
  for (const b of blocks) {
    b.draw(cx, y)
    y += b.h
  }
  rects.push(backdrop)
  return rects
}
