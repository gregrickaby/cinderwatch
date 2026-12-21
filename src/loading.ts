import * as PX from './pixelfont'
import { buildLabel, clampPct, pctText, progressAfter, wrapText } from './loading-progress'

export interface LoadStep {
  name: string
  weight: number
}

const BAR = '#ff8a3c',
  AMBER = '#e8b04a',
  DIM = '#a79e8a',
  EDGE = '#5d4c35',
  PANEL = '#0b0d14',
  EMPTY = '#1a1d28',
  RED = '#e5553c'

// The loading screen: a pixel-font bar and label drawn on a small canvas inside #load.
// Progress advances only when a step finishes, so the bar tracks real work.
export function createLoader(steps: LoadStep[]) {
  const root = document.getElementById('load')
  const cv = root?.querySelector('canvas') as HTMLCanvasElement | null | undefined
  const prog = root?.querySelector('progress') as HTMLProgressElement | null | undefined
  const live = root?.querySelector('[role=status]')
  const names = steps.map((s) => s.name.toUpperCase()),
    weights = steps.map((s) => s.weight)
  const state = { pct: 0, label: 'LOADING' }
  let failed: string[] | null = null
  Object.defineProperty(window, '__load', {
    configurable: true,
    get: () => ({ pct: state.pct, label: state.label }),
  })
  if (live) live.textContent = 'Loading'

  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3),
      cssW = Math.min(window.innerWidth - 32, 520),
      s = Math.max(1, Math.round(dpr * (window.innerWidth < 500 ? 2 : 3)))
    return { dpr, s, W: Math.max(40, Math.floor((cssW * dpr) / s)), H: 66 }
  }
  function draw() {
    if (!cv) return
    const { dpr, s, W } = layout(),
      H = failed ? 26 + failed.length * 10 : layout().H
    cv.style.width = (W * s) / dpr + 'px'
    cv.style.height = (H * s) / dpr + 'px'
    cv.width = W * s
    cv.height = H * s
    const c = cv.getContext('2d')!
    c.imageSmoothingEnabled = false
    c.scale(s, s)
    const px = (str: string, x: number, y: number, col: string, a?: string) =>
      PX.text(c, str, x, y, 1, col, { align: a || 'l', shadow: '#000000' })
    px('CINDERWATCH', W / 2, 0, AMBER, 'c')
    if (failed) {
      failed.forEach((line, i) => px(line, W / 2, 22 + i * 10, RED, 'c'))
      return
    }
    px(state.label, W / 2, 20, DIM, 'c')
    const bx = 0,
      by = 33,
      bw = W,
      bh = 12
    c.fillStyle = EDGE
    c.fillRect(bx, by, bw, bh)
    c.fillStyle = PANEL
    c.fillRect(bx + 1, by + 1, bw - 2, bh - 2)
    const n = Math.max(10, Math.min(30, Math.floor((bw - 6) / 6))),
      cw = Math.floor((bw - 6) / n) - 1,
      lit = Math.floor((state.pct / 100) * n + 0.0001)
    const x0 = bx + 3 + Math.floor((bw - 6 - n * (cw + 1) + 1) / 2)
    for (let i = 0; i < n; i++) {
      c.fillStyle = i < lit ? (i === lit - 1 ? AMBER : BAR) : EMPTY
      c.fillRect(x0 + i * (cw + 1), by + 3, cw, bh - 6)
    }
    px(pctText(state.pct), W, by + bh + 3, AMBER, 'r')
  }
  const apply = (i: number) => {
    state.label = buildLabel(names, i, PX.measure, layout().W)
    state.pct = clampPct(progressAfter(weights, i), state.pct)
    if (prog) {
      prog.value = state.pct
      prog.setAttribute('aria-label', 'Loading ' + state.pct + ' percent')
    }
    draw()
  }
  apply(0)
  return {
    begin: apply,
    done() {
      state.pct = 100
      state.label = 'LOADING'
      if (prog) {
        prog.value = 100
        prog.setAttribute('aria-label', 'Loading 100 percent')
      }
      draw()
      if (live) live.textContent = 'Ready'
    },
    fail(message: string) {
      failed = wrapText(message.toUpperCase(), PX.measure, layout().W)
      if (prog) prog.setAttribute('aria-label', 'Failed')
      if (live) live.textContent = message
      draw()
    },
  }
}

// Lets the browser paint between steps.
export function paintGap(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
}
