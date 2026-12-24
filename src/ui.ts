import * as THREE from 'three'
import { HASH, TAU, clamp, isDesktop, rnd, rr, sat } from './util'
import { R, resizeRenderer } from './post'
import { fxTimed } from './fx'
import { G, PATH_DEF, TOWER, TOWER_KINDS, TOWER_PATHS, type Tower, upgradeCost } from './towers'
import { buildCost, ringRange, runEffects, towerRange } from './economy'
import { MON } from './monsters'
import { JAM } from './jam'
import {
  buildTower,
  callWaveEarly,
  CHALLENGE,
  progressLabel,
  sellTower,
  upgradeTower,
} from './game'
import { previewFit } from './waves'
import { challengeText } from './challenge'
import { BEST_KEY, SCORE, commandLost, wavesText } from './command-score'
import {
  SCREEN,
  TOTALS,
  battlefieldLabel,
  clock,
  countdownBlocks,
  countdownLeft,
  screenKey,
  screenUp,
} from './screens'
import { biomeFor } from './biome'
import * as PX from './pixelfont'
import * as AU from './audio'
import { CAM } from './cam-state'
import { camPan, camReset, camZoomAt, camZoomBy, camZoomMin, camZoomNow, camZoomTo } from './camera'
import { sfx } from './sfx'
import {
  boardLoaded,
  buttonSize,
  drawBoardButton,
  drawModal,
  handleModalKey,
  modalOpen,
  overScreenUp,
  type HudDraw,
} from './leaderboard-hud'
import type {
  Pad,
  PlateOpts,
  PxOpts,
  RingMesh,
  StandaloneNav,
  TowerDef,
  TowerPath,
  UIState,
  UiMenu,
  UiGest,
  UiPtr,
  UiRect,
  WebkitDoc,
  WebkitEl,
} from './types'

export const state: UIState = {
  ctx: null,
  s: 3,
  insetTop: 0,
  goldShown: 0,
  hurt: 0,
  coins: [],
  msg: null,
  hover: null,
  menu: null,
  armed: null,
  idle: 99,
  mx: -1,
  my: -1,
  inside: false,
  btns: [],
  hotBtn: null,
  press: null,
  gp: { sel: -1, t: 0, prev: [], active: false },
  goldBump: 0,
  deny: 0,
  hintT: 0,
  titleT: 0,
  rangeMesh: null,
  padMesh: null,
  jamMesh: null,
  soundRect: null,
  cmdRect: null,
  lbRect: null,
  plates: [],
  manual: false,
  moved: 99,
  focus: 0,
  slainBump: 0,
  lastSlain: 0,
  touch: false,
  ptrs: new Map(),
  gest: null,
  lastTap: { t: -9, x: 0, y: 0 },
  waveRect: null,
  followRect: null,
  menuRect: null,
  wake: null,
  panning: false,
  panEnd: -9e3,
  hud: [],
  tips: [],
  tip: null,
  keys: new Set(),
  sndArmed: false,
  vvT: 0,
  vvN: 0,
  hudHot: false,
  cueMenuT: null,
  cues: [],
}
const COLR = {
  bg: 'rgba(9,11,17,0.86)',
  bg2: 'rgba(24,27,38,0.94)',
  bd: '#5d4c35',
  bdHi: '#e8b04a',
  tx: '#efe4cd',
  dim: '#a79e8a',
  amber: '#e8b04a',
  ember: '#ff8a3c',
  cold: '#8fc7ff',
  red: '#e5553c',
  dark: '#0b0d14',
  ok: '#9fd08a',
}
const _pv = new THREE.Vector3(),
  _o = new THREE.Vector3(),
  _d = new THREE.Vector3()
let challengeShown = false
export function proj(x: number, y: number, z: number) {
  _pv.set(x, y, z).project(R.cam)
  return { x: (_pv.x * 0.5 + 0.5) * R.dw, y: (1 - (_pv.y * 0.5 + 0.5)) * R.dh }
}
export function playerActive() {
  return state.manual
}
export function setManual(on: boolean) {
  state.manual = !!on
  if (!on) {
    commandLost(SCORE)
    state.menu = null
    state.armed = null
  }
}
export function banner(text: string, dur: number, big: boolean) {
  state.msg = { text, t: 0, dur, big }
}
export function ping(x: number, y: number, z: number, byPlayer: boolean) {
  fxTimed(
    4,
    x,
    y + 0.12,
    z,
    5,
    5,
    byPlayer ? 1.0 : 1.5,
    byPlayer ? 1.4 : 1.1,
    byPlayer ? 1.8 : 0.5,
    0.7,
    0.55,
    { ground: true },
  )
}
export function closeMenu() {
  state.menu = null
  state.armed = null
}
export function coinFrom(x: number, y: number, z: number, value: number) {
  if (state.coins.length > 70) {
    state.goldShown += value
    return
  }
  const p = proj(x, y, z)
  state.coins.push({
    sx: p.x,
    sy: p.y,
    t: 0,
    T: rr(0.55, 0.8),
    value,
    cx: p.x + rr(-60, 60) * state.s,
    cy: p.y - rr(30, 70) * state.s,
  })
}

function plateOn(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  o: PlateOpts = {},
) {
  const s = state.s
  x = Math.round(x)
  y = Math.round(y)
  w = Math.round(w)
  h = Math.round(h)
  c.fillStyle = o.bd || COLR.bd
  c.fillRect(x + s, y, w - 2 * s, h)
  c.fillRect(x, y + s, w, h - 2 * s)
  c.fillStyle = o.bg || COLR.bg
  c.fillRect(x + 2 * s, y + s, w - 4 * s, h - 2 * s)
  c.fillRect(x + s, y + 2 * s, w - 2 * s, h - 4 * s)
  if (o.hi) {
    c.fillStyle = o.hi
    c.fillRect(x + 2 * s, y + s, w - 4 * s, s)
  }
}
function textOn(
  c: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  col?: string,
  o?: PxOpts,
) {
  return PX.text(c, str, x, y, state.s, col || COLR.tx, o)
}
const tw = (str: string) => PX.measure(str) * state.s

function makeRing(seg: number, col: THREE.Color) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 6), 3))
  const idx: number[] = []
  for (let i = 0; i < seg; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
  }
  g.setIndex(idx)
  const m: RingMesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
      side: THREE.DoubleSide,
    }),
  )
  m.frustumCulled = false
  m.visible = false
  m.renderOrder = 6
  m.seg = seg
  R.scene.add(m)
  return m
}
const deviceRatio = () => R.dpr || 1
const eventPos = (e: PointerEvent | MouseEvent): [number, number] => [
  e.clientX * deviceRatio(),
  e.clientY * deviceRatio(),
]
function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && (!e.isPrimary || e.button !== 0)) {
    e.preventDefault()
    return
  }
  const [x, y] = eventPos(e)
  state.touch = e.pointerType !== 'mouse'
  state.mx = x!
  state.my = y!
  state.inside = true
  state.gp.active = false
  state.moved = 0
  state.ptrs.set(e.pointerId, { x, y, x0: x, y0: y })
  audioGesture()
  CAM.za = null
  if (state.ptrs.size === 1) {
    const b = btnAt(x!, y!)
    state.gest = { mode: 'tap', hud: !!b || hudAt(x!, y!), btn: b }
    if (!state.touch) {
      const hp = pickPad(x!, y!)
      state.gest.pad0 = hp ? hp.pad : null
      state.gest.late = performance.now() - state.panEnd < 120
    }
    state.press = b ? b.id! : null
  } else if (state.ptrs.size === 2 && !modalOpen()) {
    const [a, b] = [...state.ptrs.values()]
    state.gest = {
      mode: 'pinch',
      d: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
      cx: (a!.x + b!.x) / 2,
      cy: (a!.y + b!.y) / 2,
    }
    state.press = null
  }
  e.preventDefault()
}
function onPointerMove(e: PointerEvent) {
  const [x, y] = eventPos(e),
    p = state.ptrs.get(e.pointerId)
  if (e.pointerType === 'mouse' || p) {
    state.mx = x!
    state.my = y!
    state.inside = true
    state.moved = 0
    state.gp.active = false
  }
  if (!p) return
  const g = state.gest
  if (g && g.mode === 'pinch' && state.ptrs.size >= 2) {
    p.x = x!
    p.y = y!
    const [a, b] = [...state.ptrs.values()],
      d = Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
      cx = (a!.x + b!.x) / 2,
      cy = (a!.y + b!.y) / 2
    camPan(cx - g.cx!, cy - g.cy!)
    camZoomAt(d / g.d!, cx, cy)
    g.d = d
    g.cx = cx
    g.cy = cy
    return
  }
  if (
    g &&
    g.mode === 'tap' &&
    !g.hud &&
    Math.hypot(x! - p.x0, y! - p.y0) > (state.touch ? 10 : 6) * deviceRatio()
  ) {
    g.mode = 'pan'
    state.press = null
    if (!state.touch)
      try {
        R.canvas.setPointerCapture(e.pointerId)
      } catch {}
  }
  if (g && g.mode === 'pan') camPan(x! - p.x, y! - p.y)
  p.x = x!
  p.y = y!
}
function onPointerUp(e: PointerEvent) {
  const p = state.ptrs.get(e.pointerId)
  if (!p) return
  state.ptrs.delete(e.pointerId)
  audioGesture()
  keepAwake()
  const g = state.gest
  if (g && g.mode === 'pan' && !state.touch) {
    state.panEnd = performance.now()
    try {
      R.canvas.releasePointerCapture(e.pointerId)
    } catch {}
  }
  if (state.ptrs.size === 0) {
    if (g && g.mode === 'tap' && e.type === 'pointerup' && tapOk(g, p)) onTap(p.x, p.y, g.btn!)
    state.gest = null
    state.press = null
    if (state.touch) state.inside = false
  } else if (g && g.mode === 'pinch') state.gest = { mode: 'pan' }
}
function tapOk(g: UiGest, p: UiPtr) {
  if (state.touch) return true
  if (g.btn) return inRect(g.btn, p.x, p.y, 8)
  if (g.hud) return true
  if (g.late) return false
  const h = pickPad(p.x, p.y)
  return (h ? h.pad : null) === g.pad0
}
function onWheel(e: WheelEvent) {
  if (modalOpen()) {
    e.preventDefault()
    return
  }
  const [x, y] = eventPos(e),
    d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  camZoomTo(camZoomNow() * Math.exp(-clamp(d, -160, 160) * (e.ctrlKey ? 0.012 : 0.0024)), x, y, 16)
  e.preventDefault()
}
function listenPointer() {
  window.addEventListener('pointerdown', onPointerDown, { passive: false })
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  window.addEventListener('pointerleave', () => {
    if (!state.ptrs.size) state.inside = false
  })
  document.addEventListener('mouseleave', () => {
    if (!state.ptrs.size) state.inside = false
  })
  window.addEventListener('wheel', onWheel, { passive: false })
}
function stopDefault(e: Event) {
  if (e.cancelable) e.preventDefault()
}
function onTouchStart(e: TouchEvent) {
  stopDefault(e)
  const n = e.touches.length
  if (n < state.ptrs.size) {
    const keys = [...state.ptrs.keys()]
    for (let i = 0; i < keys.length - n; i++) state.ptrs.delete(keys[i]!)
    if (state.ptrs.size <= 1) {
      const p = [...state.ptrs.values()][0]
      state.gest = p ? { mode: 'tap', hud: !!btnAt(p.x, p.y) || hudAt(p.x, p.y) } : null
    }
  }
}
function onTouchEnd(e: TouchEvent) {
  audioGesture()
  stopDefault(e)
  if (!e.touches.length && state.ptrs.size)
    setTimeout(() => {
      if (state.ptrs.size) dropTouches()
    }, 80)
}
function listenTouch() {
  for (const ev of [
    'touchmove',
    'touchcancel',
    'dblclick',
    'gesturestart',
    'gesturechange',
    'gestureend',
  ])
    document.addEventListener(ev, stopDefault, { passive: false })
  document.addEventListener('touchstart', onTouchStart, { passive: false })
  document.addEventListener('touchend', onTouchEnd, { passive: false })
}
function onKeyDown(e: KeyboardEvent) {
  if (modalOpen()) {
    state.keys.clear()
    if (screenUp(SCREEN)) audioGesture()
    if (!e.repeat || (e.key.startsWith('Arrow') && !screenUp(SCREEN)))
      handleModalKey(
        e.key === 'Tab' && e.shiftKey ? 'ShiftTab' : e.key,
        e.ctrlKey || e.metaKey || e.altKey,
      )
    e.preventDefault()
    return
  }
  if (PAN[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) {
    state.keys.add(e.code)
    e.preventDefault()
  }
  if (e.repeat) return
  audioGesture()
  keepAwake()
  state.touch = false
  const k = e.key
  const fk = state.menu && state.menu.tower && state.menu.tower.lvl === 2 ? state.menu.tower : null
  if (fk && (k === '1' || k === '2')) {
    touchInput()
    doUpgrade(fk, +k - 1)
    e.preventDefault()
  } else if (k >= '1' && k <= '4') {
    pickKind(TOWER_KINDS[+k - 1]!)
    e.preventDefault()
  } else if (k === ' ' || k === 'Enter') {
    callWave()
    e.preventDefault()
  } else if (k === 'Escape') {
    closeMenu()
  } else if (k === 'u' || k === 'U') {
    const t = (state.menu && state.menu.tower) || (state.hover && state.hover.tower)
    if (t) {
      touchInput()
      doUpgrade(t)
    }
  } else if (k === 'x' || k === 'X' || k === 'Delete' || k === 'Backspace') {
    const t = state.menu && state.menu.tower
    if (t) {
      touchInput()
      if (state.menu!.sellArm) doSell(t)
      else {
        state.menu!.sellArm = true
        sfx('uiHover', t.x, t.z, 0.8)
      }
    }
  } else if (k === 'p' || k === 'P') {
    togglePause()
  } else if (k === 'Tab') {
    cycleSpeed()
    e.preventDefault()
  } else if (k === '0') {
    camReset()
  } else if (k === 'm' || k === 'M') {
    setMute(!AU.state.muted)
  } else if (k === '+' || k === '=') {
    camZoomBy(1.4)
  } else if (k === '-' || k === '_') {
    camZoomBy(1 / 1.4)
  } else if (k === 'c' || k === 'C') {
    toggleCommand()
  } else if (k === 'f' || k === 'F' || k === 'Home') {
    camReset()
  }
}
function listenKeys() {
  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.code)
  })
  window.addEventListener('blur', () => state.keys.clear())
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('keydown', onKeyDown)
}

export function init() {
  const cv = document.getElementById('hud') as HTMLCanvasElement
  const c2d = cv.getContext('2d')
  if (!c2d) throw new Error('no 2d context for the hud canvas')
  c2d.imageSmoothingEnabled = false
  state.ctx = c2d
  state.rangeMesh = makeRing(96, new THREE.Color(1.5, 1.15, 0.6))
  state.padMesh = makeRing(40, new THREE.Color(2.2, 1.7, 0.9))
  state.touch = !!(
    (window as Partial<Window>).matchMedia && matchMedia('(pointer: coarse)').matches
  )
  listenPointer()
  listenTouch()
  if (window.visualViewport)
    for (const ev of ['resize', 'scroll']) window.visualViewport.addEventListener(ev, fixPageZoom)
  try {
    if (localStorage.getItem('cinderwatch.muted') === '1') AU.state.muted = true
    G.best = +localStorage.getItem(BEST_KEY)! || 0
  } catch {}
  listenKeys()
}
const PAN: Record<string, number[]> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  KeyA: [1, 0],
  KeyD: [-1, 0],
  KeyW: [0, 1],
  KeyS: [0, -1],
}
function togglePause() {
  G.paused = !G.paused
  sfx('uiClick', CAM.x, CAM.z, 0.6)
}
function cycleSpeed() {
  G.speed = (G.speed % 3) + 1
  if (G.paused) G.paused = false
  sfx('uiClick', CAM.x, CAM.z, 0.6)
}
function soundTap() {
  if (AU.state.ready && state.sndArmed) setMute(!AU.state.muted)
}
export function sawMonster(type: string) {
  const { tip, jamTip } = MON[type]!
  if (firstSight(type) && tip && state.tips.length < 4) state.tips.push({ type })
  if (G.level >= JAM.level && jamTip && state.tips.length < 4 && firstSight('jam:' + type))
    state.tips.push({ type, jam: true })
}
function firstSight(key: string) {
  if (G.seen[key]) return false
  G.seen[key] = 1
  return true
}
export function keepAwake() {
  try {
    if (navigator.wakeLock && !document.hidden && (!state.wake || state.wake.released))
      navigator.wakeLock.request('screen').then(
        (w) => {
          state.wake = w
        },
        () => {},
      )
  } catch {}
}
export function dropTouches() {
  state.ptrs.clear()
  state.gest = null
  state.press = null
  if (state.touch) state.inside = false
}
function fixPageZoom() {
  const vv = window.visualViewport,
    m = document.getElementById('vp')
  if (!vv || !m || Math.abs(vv.scale - 1) < 0.02) {
    state.vvN = 0
    return
  }
  const now = performance.now()
  if (now - state.vvT < 250 || state.vvN > 12) return
  state.vvT = now
  state.vvN++
  const c =
    'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover'
  m.setAttribute('content', c + ',shrink-to-fit=no')
  setTimeout(() => {
    m.setAttribute('content', c)
    try {
      window.scrollTo(0, 0)
    } catch {}
    resizeRenderer()
  }, 40)
}
function setMute(b: boolean) {
  AU.setMuted(b)
  try {
    localStorage.setItem('cinderwatch.muted', b ? '1' : '0')
  } catch {}
}
function fullscreenOK() {
  const d = document as WebkitDoc
  return (
    !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) &&
    !(window.navigator as StandaloneNav).standalone
  )
}
function isFull() {
  const d = document as WebkitDoc
  return !!(d.fullscreenElement || d.webkitFullscreenElement)
}
function toggleFull() {
  const d = document as WebkitDoc,
    el = d.documentElement as WebkitEl
  try {
    if (isFull()) (d.exitFullscreen || d.webkitExitFullscreen).call(d)
    else {
      const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, {
        navigationUI: 'hide',
      })
      if (r && r.catch) r.catch(() => {})
    }
  } catch {}
}
function buzz(p: number | number[]) {
  if (state.touch && navigator.vibrate) {
    try {
      navigator.vibrate(p)
    } catch {}
  }
}
function inRect(r: UiRect | null | undefined, x: number, y: number, min = 0) {
  if (!r) return false
  const m = min * (R.dpr || 1),
    mw = Math.max(0, m - r.w) / 2,
    mh = Math.max(0, m - r.h) / 2
  return x >= r.x - mw && x <= r.x + r.w + mw && y >= r.y - mh && y <= r.y + r.h + mh
}
function btnAt(x: number, y: number) {
  const m = state.touch ? 44 : 0
  for (const b of state.btns) if (inRect(b, x, y, m)) return b
  // The menu is drawn over the HUD plates, and a modal over the menu.
  if (!modalOpen() && hudAt(x, y)) return null
  for (const b of state.hud) if (inRect(b, x, y, m)) return b
  return null
}
function hudAt(x: number, y: number) {
  return inRect(state.menuRect, x, y, 0)
}
function callWave() {
  touchInput()
  if (callWaveEarly()) {
    sfx('uiClick', CAM.x, CAM.z, 0.8)
    buzz(10)
  } else sfx('uiDeny', CAM.x, CAM.z, 0.5)
}
function audioGesture() {
  if (!AU.state.ready) AU.unlock()
}
function touchInput() {
  state.idle = 0
  state.manual = true
}
function toggleCommand() {
  setManual(!state.manual)
  state.idle = 0
  sfx('uiClick', CAM.x, CAM.z, 0.8)
}
function deny() {
  state.deny = 1
  sfx('uiDeny', CAM.x, CAM.z, 0.6)
  buzz([18, 40, 18])
}
function doBuild(pad: Pad, kind: string) {
  touchInput()
  if (buildTower(pad, kind, true)) {
    sfx('uiClick', pad.x, pad.z, 0.8)
    buzz(12)
    state.menu = null
    state.armed = null
    return true
  }
  deny()
  return false
}
function doUpgrade(t: Tower, pi?: number): boolean {
  if (t.lvl === 2 && pi === undefined) {
    if (!state.menu || state.menu.tower !== t) {
      state.menu = { pad: t.pad, tower: t, t: 0, focus: 0, sel: null, psel: null, sellArm: false }
      sfx('uiHover', t.x, t.z, 0.9)
    } else if (state.menu.psel !== null) return doUpgrade(t, state.menu.psel)
    return false
  }
  if (upgradeTower(t, true, pi)) {
    sfx('uiClick', t.x, t.z, 0.8)
    buzz(12)
    state.menu = null
    return true
  }
  deny()
  return false
}
function statLine(d: TowerDef, lvl: number, kind: string) {
  if (kind === 'guard')
    return (
      d.n![lvl] +
      ' ' +
      (d.path === 'knights' ? 'knights' : d.path === 'assassins' ? 'assassins' : 'footmen') +
      ' · ' +
      d.hp![lvl] +
      ' health'
    )
  const r = 'Range ' + towerRange(d, lvl).toFixed(1) + ' · ',
    { damage, speed } = runEffects(),
    dmg = Math.round(d.dmg[lvl]! * damage)
  if (d.beam) {
    const [lo, hi] = d.beam.map((b) => Math.round(b * damage * speed))
    return r + 'Burn ' + lo + '-' + hi + '/s'
  }
  if (d.poison) return r + 'Damage ' + dmg + ' + poison'
  if (d.salvo) return r + 'Damage ' + d.salvo + 'x' + dmg
  return r + 'Damage ' + dmg
}
function doSell(t: Tower) {
  if (sellTower(t)) {
    state.menu = null
    return true
  }
  return false
}
function pickKind(kind: string) {
  touchInput()
  if (state.menu && state.menu.pad && !state.menu.pad.tower) {
    doBuild(state.menu.pad, kind)
    return
  }
  if (state.hover && !state.hover.tower) {
    doBuild(state.hover.pad, kind)
    return
  }
  if (state.gp.active && state.gp.sel >= 0 && !G.B.pads[state.gp.sel]!.tower) {
    doBuild(G.B.pads[state.gp.sel]!, kind)
    return
  }
  state.armed = state.armed === kind ? null : kind
  state.menu = null
  sfx('uiHover', CAM.x, CAM.z, 0.7)
}
function pickPad(mx: number, my: number) {
  if (!G.B || G.phase !== 'play') return null
  const cam = R.cam
  _o.set((mx / R.dw) * 2 - 1, 1 - (my / R.dh) * 2, -1).unproject(cam)
  cam.getWorldDirection(_d)
  let best: Pad | null = null,
    bd = 1e9
  const slop = state.touch ? clamp((24 * (R.viewW || 40)) / (R.cssW || 800), 1.55, 2.3) : 1.55
  for (const pad of G.B.pads) {
    const top = pad.tower ? Math.min(3.4, pad.tower.mounts ? pad.tower.mounts.top : 2) : 0.1
    for (let h = 0; h <= top; h += 0.6) {
      const t = (pad.y + h - _o.y) / _d.y,
        x = _o.x + _d.x * t,
        z = _o.z + _d.z * t,
        d = Math.hypot(x - pad.x, z - pad.z),
        r = h === 0 ? slop : slop - 0.55
      if (d < r && d + h * 0.01 < bd) {
        bd = d
        best = pad
      }
    }
  }
  return best ? { pad: best, tower: best.tower } : null
}
/** True on the preview plate, which keeps taps and hover from the pads under it. A menu is on top of it. */
function onPreview(x: number, y: number) {
  const r = state.plates.find((q) => q.id === 'preview')
  return !modalOpen() && !inRect(state.menuRect, x, y) && inRect(r, x, y)
}
function onTap(x: number, y: number, held?: UiRect | null) {
  const now = performance.now()
  const b = held && inRect(held, x, y, state.touch ? 44 : 8) ? held : btnAt(x, y)
  if (onPreview(x, y) && (!b || b.hud)) return closeMenu()
  if (b) {
    if (!b.hud) touchInput()
    b.fn!()
    return
  }
  if (inRect(state.menuRect, x, y, 0)) return
  const h = pickPad(x, y)
  if (h) {
    touchInput()
    state.lastTap.t = -9
    if (!h.tower && state.armed) {
      doBuild(h.pad, state.armed)
      return
    }
    if (state.menu && state.menu.pad === h.pad) {
      state.menu = null
      return
    }
    state.menu = {
      pad: h.pad,
      tower: h.tower,
      t: 0,
      focus: 0,
      sel: null,
      psel: null,
      sellArm: false,
    }
    state.armed = null
    sfx('uiHover', h.pad.x, h.pad.z, 0.9)
    buzz(6)
    return
  }
  if (state.menu || state.armed) {
    state.menu = null
    state.armed = null
    state.lastTap.t = -9
    return
  }
  if (
    now - state.lastTap.t < 330 &&
    Math.hypot(x - state.lastTap.x, y - state.lastTap.y) < 40 * (R.dpr || 1)
  ) {
    state.lastTap.t = -9
    if (CAM.man && CAM.mzoom > 1.3) camReset()
    else camZoomTo(Math.max(1.9, (CAM.man ? CAM.mzoom : CAM.zoom) * 1.6), x, y)
  } else {
    state.lastTap.t = now
    state.lastTap.x = x
    state.lastTap.y = y
  }
}
function setRing(mesh: RingMesh, cx: number, cz: number, radius: number, width: number) {
  const P = mesh.geometry.attributes.position,
    a = P!.array,
    H = G.B.heightAt,
    n = mesh.seg
  for (let i = 0; i <= n!; i++) {
    const t = (i / n!) * TAU,
      c = Math.cos(t),
      s = Math.sin(t)
    for (let k = 0; k < 2; k++) {
      const r = radius + (k ? width : 0),
        x = cx + c * r,
        z = cz + s * r,
        o = (i * 2 + k) * 3
      a[o] = x
      a[o + 1] = H(x, z) + 0.1
      a[o + 2] = z
    }
  }
  P!.needsUpdate = true
  mesh.visible = true
}
// The d-pad buttons, from 12.
const PAD_ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
function pollGamepad(dt: number) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []
  let gp = null
  for (const p of pads)
    if (p && p.connected) {
      gp = p
      break
    }
  if (!gp || !G.B) return
  const st = state.gp,
    b = (i: number) => !!(gp.buttons[i] && gp.buttons[i].pressed),
    was = (i: number) => !!st.prev[i],
    hit = (i: number) => b(i) && !was(i)
  if (screenUp(SCREEN)) {
    PAD_ARROWS.forEach((key, i) => {
      if (hit(12 + i)) screenKey(SCREEN, key)
    })
    if (hit(0)) {
      audioGesture()
      if (screenKey(SCREEN, 'Enter')) sfx('uiClick', CAM.x, CAM.z, 0.8)
    }
    for (let i = 0; i < 16; i++) st.prev[i] = b(i)
    return
  }
  if (G.phase !== 'play' || modalOpen()) return
  let ax =
      (Math.abs(gp.axes[0]!) > 0.5 ? Math.sign(gp.axes[0]!) : 0) +
      (b(15) ? 1 : 0) -
      (b(14) ? 1 : 0),
    ay =
      (Math.abs(gp.axes[1]!) > 0.5 ? Math.sign(gp.axes[1]!) : 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0)
  st.t -= dt
  if ((ax || ay) && st.t <= 0) {
    st.t = 0.22
    st.active = true
    touchInput()
    audioGesture()
    if (state.menu) {
      const n = state.btns.length || 1
      state.menu.focus = (((state.menu.focus + (ax || ay)) % n) + n) % n
      sfx('uiHover', CAM.x, CAM.z, 0.6)
    } else {
      const P = G.B.pads
      if (st.sel < 0) st.sel = 0
      const cur = proj(P[st.sel]!.x, P[st.sel]!.y, P[st.sel]!.z)
      let best = -1,
        bs = 1e9
      P.forEach((p, i) => {
        if (i === st.sel) return
        const q = proj(p.x, p.y, p.z),
          dx = q.x - cur.x,
          dy = q.y - cur.y,
          along = dx * ax + dy * ay
        if (along <= 4) return
        const off = Math.abs(-dx * ay + dy * ax),
          sc = along + off * 2.2
        if (sc < bs) {
          bs = sc
          best = i
        }
      })
      if (best >= 0) {
        st.sel = best
        sfx('uiHover', CAM.x, CAM.z, 0.6)
      }
    }
  }
  if (!ax && !ay) st.t = 0
  if (hit(0)) {
    touchInput()
    audioGesture()
    st.active = true
    if (st.sel < 0) st.sel = 0
    if (state.menu) {
      const bt = state.btns[state.menu.focus]
      if (bt) bt.fn!()
    } else {
      const pad = G.B.pads[st.sel]
      state.menu = {
        pad: pad!,
        tower: pad!.tower,
        t: 0,
        focus: 0,
        sel: null,
        psel: null,
        sellArm: false,
      }
      sfx('uiHover', pad!.x, pad!.z, 0.9)
    }
  }
  if (hit(1)) {
    closeMenu()
    touchInput()
  }
  if (hit(2)) {
    const pad = st.sel >= 0 ? G.B.pads[st.sel] : null
    if (pad && pad.tower) {
      touchInput()
      doUpgrade(pad.tower)
    }
  }
  if (hit(3) || hit(9)) callWave()
  for (let i = 0; i < 16; i++) st.prev[i] = b(i)
}

// The orange ring under the tower a jammer is about to jam.
function updateJamRing() {
  const t = G.jam.target
  if (!t) {
    if (state.jamMesh) state.jamMesh.visible = false
    return
  }
  const pulse = 0.5 + 0.5 * Math.sin(G.t * 10)
  state.jamMesh ||= makeRing(40, new THREE.Color(1.3, 0.2, 0))
  setRing(state.jamMesh, t.x, t.z, 1.7 + 0.2 * pulse, 0.22)
  state.jamMesh.material.opacity = 0.65 + 0.35 * pulse
}
export function update(dt: number) {
  updateJamRing()
  state.idle += dt
  state.moved += dt
  state.hurt = Math.max(0, state.hurt - dt * 1.6)
  state.goldBump = Math.max(0, state.goldBump - dt * 5)
  state.deny = Math.max(0, state.deny - dt * 3)
  if (CHALLENGE && screenUp(SCREEN) && SCREEN.kind === 'start') challengeShown = true
  if (!screenUp(SCREEN)) state.titleT += dt
  if (!challengeShown && state.titleT >= 7 && CHALLENGE && !state.msg) {
    challengeShown = true
    banner(challengeText(CHALLENGE), 5, false)
  }
  state.slainBump = Math.max(0, state.slainBump - dt * 4)
  if (G.slain !== state.lastSlain) {
    state.lastSlain = G.slain
    state.slainBump = 1
  }
  {
    const dpr = R.dpr || 1,
      iw = (n: string) => PX.iconSize(n)[0],
      m3 = PX.measure('000')
    let sc = Math.max(2, Math.round(clamp(Math.min(R.cssH / 430, R.cssW / 225), 1.6, 4) * dpr))
    let st = 4
    for (const [ic, v] of [
      ['flame', G.lives],
      ['coin', Math.floor(state.goldShown)],
      ['skull', G.slain],
    ] as [string, number][])
      st += iw(ic)! + 8 + Math.max(PX.measure('' + v), m3)
    const cm =
        Math.max(
          iw('helm')! + 3 + PX.measure('AI commander'),
          PX.measure(state.touch ? 'Tap a pad to play' : 'Click a pad to take over'),
        ) + 12,
      minS = Math.max(2, Math.ceil(1.3 * dpr))
    while (sc > minS && (st + cm + 13) * sc + R.safe[0] + R.safe[2] > R.dw) sc--
    state.s = sc
  }
  state.panning = !!(state.gest && state.gest.mode === 'pan')
  if (AU.state.ready && !state.ptrs.size) state.sndArmed = true
  if (state.keys.size) {
    let kx = 0,
      ky = 0
    for (const k of state.keys) {
      kx += PAN[k]![0]!
      ky += PAN[k]![1]!
    }
    if (kx || ky) {
      CAM.za = null
      camPan(kx * R.dh * 0.9 * dt, ky * R.dh * 0.9 * dt)
    }
  }
  if (state.tip) {
    state.tip.t += dt
    if (state.tip.t > 5.2) state.tip = null
  } else if (state.tips.length && state.titleT > 7.5) state.tip = { ...state.tips.shift()!, t: 0 }
  if (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > 0.02) fixPageZoom()
  pollGamepad(dt)
  if (state.menu) {
    state.menu.t += dt
    if ((state.menu.tower && !state.menu.tower.alive) || G.phase !== 'play') state.menu = null
    else if (state.menu.pad.tower !== state.menu.tower) state.menu.tower = state.menu.pad.tower
  }
  if (G.phase !== 'play') {
    state.armed = null
    state.hover = null
  } else
    state.hover =
      state.inside &&
      !state.touch &&
      !state.hotBtn &&
      !state.panning &&
      !onPreview(state.mx, state.my)
        ? pickPad(state.mx, state.my)
        : null
  if (state.goldShown > G.gold) state.goldShown = G.gold
  if (!state.coins.length && state.goldShown < G.gold)
    state.goldShown = Math.min(
      G.gold,
      state.goldShown + Math.max(1, (G.gold - state.goldShown) * 6 * dt),
    )
  const tgt = state.menu
    ? state.menu
    : state.gp.active && state.gp.sel >= 0 && G.phase === 'play'
      ? { pad: G.B.pads[state.gp.sel], tower: G.B.pads[state.gp.sel]!.tower }
      : state.hover
  if (tgt && G.B && G.phase === 'play') {
    const pad = tgt.pad,
      pulse = 0.5 + 0.5 * Math.sin(G.t * 5)
    setRing(state.padMesh!, pad!.x, pad!.z, 1.5, 0.1)
    state.padMesh!.material.opacity = tgt === state.hover ? 0.75 : 0.45 + 0.25 * pulse
    let range = 0
    if (tgt.tower)
      range =
        state.menu &&
        state.menu.tower === tgt.tower &&
        state.menu.pview !== undefined &&
        state.menu.pview !== null
          ? ringRange(
              tgt.tower.kind,
              PATH_DEF[TOWER_PATHS[tgt.tower.kind]![state.menu.pview]!.key]!,
              3,
            )
          : ringRange(tgt.tower.kind, tgt.tower.def, tgt.tower.lvl)
    else {
      const kind =
        (state.menu && (state.menu.sel || (state.hotBtn && state.hotBtn.kind))) ||
        state.armed ||
        (state.menu &&
          state.btns[state.menu.focus] &&
          state.gp.active &&
          state.btns[state.menu.focus]!.kind) ||
        'archer'
      range = ringRange(kind, TOWER[kind]!, 0)
    }
    setRing(state.rangeMesh!, pad!.x, pad!.z, range, 0.07)
    state.rangeMesh!.material.opacity = 0.34
  } else {
    state.padMesh!.visible = false
    state.rangeMesh!.visible = false
  }
  R.canvas.style.cursor = state.panning
    ? 'grabbing'
    : state.hotBtn || state.hover || state.hudHot
      ? 'pointer'
      : 'default'
}

function drawUpgradeCues(c: CanvasRenderingContext2D, s: number, W: number, H: number) {
  const mt = state.menu && state.menu.tower ? state.menu.tower : null
  if (mt && mt !== state.cueMenuT && state.cues.some((q) => q.idx === mt.idx)) mt.cueSeen = mt.lvl
  state.cueMenuT = mt
  state.cues = []
  if (G.phase === 'play')
    for (const t of G.towers) {
      if (
        !t.alive ||
        t.state !== 'active' ||
        t.lvl >= 3 ||
        t.cueSeen === t.lvl ||
        (state.menu && state.menu.tower === t)
      )
        continue
      const cost =
        t.lvl === 2 ? Math.min(upgradeCost(t, 0)!, upgradeCost(t, 1)!) : upgradeCost(t, 0)
      if (G.gold < cost!) continue
      const q = (G.t + t.idx * 0.37) % 2.4,
        lit = q >= 1.2,
        [cw, ch] = PX.iconSize('chevLit'),
        p = proj(t.x, t.pad.y + (t.mounts ? t.mounts.top : 2) + 0.45, t.z)
      const x = p.x - (cw! * s) / 2,
        y = p.y - 2 * s - ch! * s - (q >= 1.2 && q < 2 ? s : 0)
      if (x < -cw! * s || x > W || y < -ch! * s || y > H) continue
      PX.icon(c, lit ? 'chevLit' : 'chevDim', x, y, s)
      state.cues.push({ idx: t.idx })
    }
}
function drawHealthBars(c: CanvasRenderingContext2D, W: number, H: number, LH: number) {
  const pix = Math.max(1, Math.round(R.dh / R.ih))
  for (const b of G.hbars) {
    const p = proj(b.x, b.y, b.z),
      w = (b.boss ? 34 : b.man ? 8 : 9) * pix,
      h = (b.boss ? 2 : 1) * pix,
      x = Math.round(p.x - w / 2),
      y = Math.round(p.y)
    if (x < -w || x > W || y < 0 || y > H) continue
    c.globalAlpha = b.f >= 0.999 ? 0.4 : 0.95
    c.fillStyle = COLR.dark
    c.fillRect(x - pix, y - pix, w + 2 * pix, h + 2 * pix)
    c.fillStyle = b.man ? '#7fb6ea' : b.f > 0.5 ? '#d9a13c' : b.f > 0.25 ? '#e0762c' : '#e04a32'
    c.fillRect(x, y, Math.max(pix, Math.round(w * b.f)), h)
    c.globalAlpha = 1
    if (b.boss)
      textOn(c, b.name!, p.x, y - LH - 2 * pix, COLR.tx, { align: 'c', outline: COLR.dark })
  }
}
function drawStats(
  hd: HudDraw,
  stats: string[][],
  x0: number,
  y0: number,
  wS: number,
  hS: number,
  goldPos: { x: number; y: number },
) {
  const { c, s, plate, text, pad, LH } = hd
  plate(x0, y0, wS, hS, state.hurt > 0 ? { bd: COLR.red } : {})
  state.plates.push({ id: 'stats', x: x0, y: y0, w: wS, h: hS })
  let x = x0 + pad
  for (const st of stats) {
    const [iw, ih] = PX.iconSize(st[0]!)
    const iy = y0 + Math.round((hS - ih! * s) / 2)
    PX.icon(c, st[0]!, x, iy, s, st[0] === 'flame' ? 0.55 + 0.45 * (G.lives / G.maxLives) : 1)
    if (st[0] === 'coin') {
      goldPos.x = x + (iw! * s) / 2
      goldPos.y = iy + (ih! * s) / 2
    }
    x += iw! * s + 2 * s
    text(st[1]!, x, y0 + Math.round((hS - LH) / 2) + s, st[2])
    x += Math.max(tw(st[1]!), tw('000')) + 6 * s
  }
}
function drawWavePlate(
  hd: HudDraw,
  xw: number,
  yw: number,
  wW: number,
  hV: number,
  callable: boolean,
  wn: string,
  wp: string,
  sub: string,
  frac: number,
) {
  const { c, s, W, plate, text, over, touch: tch, pad, LH } = hd,
    bw = PX.iconSize('banner')[0]! * s
  const hotW = callable && over(xw, yw, wW, hV)
  state.waveRect = callable
    ? { id: 'wave', x: xw, y: yw, w: wW, h: hV, hot: hotW, fn: callWave, hud: true }
    : null
  if (callable) state.hud.push(state.waveRect!)
  if (hotW) state.hudHot = true
  plate(
    xw,
    yw,
    wW,
    hV,
    hotW ? { bd: COLR.bdHi, bg: COLR.bg2 } : callable && tch ? { bd: '#8a6a3a' } : {},
  )
  const tx0 = Math.round(W / 2 - (bw + 3 * s + tw(wn)) / 2)
  PX.icon(c, 'banner', tx0, yw + pad - s, s)
  text(wn, tx0 + bw + 3 * s, yw + pad, COLR.amber)
  text(wp, W / 2, yw + pad + LH + 3 * s, COLR.tx, { align: 'c' })
  text(sub, W / 2, yw + pad + LH * 2 + 4 * s, callable && (tch || hotW) ? COLR.tx : COLR.dim, {
    align: 'c',
  })
  if (frac >= 0) {
    c.fillStyle = '#2a2620'
    c.fillRect(xw + 3 * s, yw + hV - 3 * s, wW - 6 * s, s)
    c.fillStyle = COLR.amber
    c.fillRect(xw + 3 * s, yw + hV - 3 * s, Math.round((wW - 6 * s) * sat(frac)), s)
  }
}
function drawCommandPlate(
  hd: HudDraw,
  xc: number,
  yc: number,
  cW: number,
  hW: number,
  you: boolean,
  ct: string,
  cs: string,
) {
  const { c, s, plate, text, over, pad, LH } = hd,
    ic = you ? 'hand' : 'helm',
    icw = PX.iconSize(ic)[0]! * s
  const hotC = over(xc, yc, cW, hW)
  state.cmdRect = { id: 'cmd', x: xc, y: yc, w: cW, h: hW, hot: hotC, fn: toggleCommand, hud: true }
  state.hud.push(state.cmdRect)
  if (hotC) state.hudHot = true
  plate(xc, yc, cW, hW, hotC ? { bd: COLR.bdHi, bg: COLR.bg2 } : you ? { bd: COLR.bdHi } : {})
  PX.icon(c, ic, xc + pad, yc + pad - s, s)
  text(ct, xc + pad + icw + 3 * s, yc + pad, you ? COLR.amber : COLR.tx)
  text(cs, xc + pad, yc + pad + LH + s, COLR.dim)
}
const overlaps = (a: Omit<UiRect, 'id'>, b: Omit<UiRect, 'id'>) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** Draws the next wave's monsters under the wave plate, and returns the y where that plate ends. */
function drawPreview(hd: HudDraw, xw: number, yw: number, wW: number, hV: number) {
  if (G.phase !== 'play' || G.spawning || G.bossWave || G.nextIn <= 0 || !G.next) return 0
  const { c, s, W, safe, plate, text, touch: tch } = hd,
    iL = safe[0]!,
    iR = safe[2]!,
    maxW = Math.min(240, Math.floor((W - iL - iR) / s) - 10),
    fit = previewFit(G.next, PX.measure, maxW),
    w = fit.w * s,
    h = 23 * s,
    x = clamp(Math.round(xw + wW / 2 - w / 2), iL + 5 * s, W - iR - 5 * s - w)
  let y = yw + hV + 3 * s,
    hit
  while ((hit = state.plates.find((r) => overlaps({ x, y, w, h }, r)))) y = hit.y + hit.h + 3 * s
  const boss = fit.cells.some((q) => q.boss),
    bd = boss
      ? COLR.ember
      : state.waveRect?.hot
        ? COLR.bdHi
        : state.waveRect && tch
          ? '#8a6a3a'
          : COLR.bd
  plate(x, y, w, h, { bd })
  let cx = x + 5 * s
  for (const q of fit.cells) {
    if (q.boss) {
      c.fillStyle = COLR.ember
      c.fillRect(cx, y + 3 * s, 17 * s, 17 * s)
      c.fillStyle = COLR.dark
      c.fillRect(cx + s, y + 4 * s, 15 * s, 15 * s)
    }
    PX.icon(c, q.type, cx + (q.boss ? 2 * s : 0), y + 5 * s, s)
    text(q.label, cx + q.textX * s, y + 8 * s, q.boss ? COLR.ember : COLR.tx)
    cx += (q.w + 6) * s
  }
  if (fit.more) text(fit.more, cx, y + 8 * s, COLR.amber)
  state.plates.push({ id: 'preview', x, y, w, h })
  return y + h
}
// The wave plate and the commander plate share a row and move down together when it is narrow.
function drawWaveAndCommand(
  hd: HudDraw,
  lbSz: ReturnType<typeof buttonSize> | null,
  x0: number,
  y0: number,
  wS: number,
  hS: number,
) {
  const { s, W, over, touch: tch, pad, LH, Wr, g3 } = hd
  const wn = G.B.bio.name,
    wp = progressLabel(),
    callable = G.phase === 'play' && !G.spawning && !G.bossWave && G.nextIn > 0.4
  let sub,
    frac = -1
  if (G.phase === 'play') {
    if (!G.spawning && !G.bossWave && G.nextIn > 0) {
      sub =
        callable &&
        (tch ||
          over(
            state.waveRect ? state.waveRect.x : -1,
            state.waveRect ? state.waveRect.y : -1,
            state.waveRect ? state.waveRect.w : 0,
            state.waveRect ? state.waveRect.h : 0,
          ))
          ? (tch ? 'Tap to call · +' : 'Call now · +') + Math.round(G.nextIn * 3)
          : 'Next wave in ' + Math.ceil(G.nextIn)
      frac = 1 - G.nextIn / 6.5
    } else {
      const n = G.mons.length + G.queue.length
      sub = n + ' on the road'
    }
  } else
    sub =
      G.phase === 'defeat'
        ? 'The fire has died'
        : G.phase === 'clear'
          ? 'Boss defeated'
          : 'A new pass awaits'
  const bw = PX.iconSize('banner')[0]! * s,
    wW =
      Math.max(
        bw + 3 * s + tw(wn),
        tw(wp),
        tw(sub),
        tw('Next wave in 0'),
        tw('Tap to call · +00'),
      ) +
      pad * 2 +
      4 * s,
    hW = LH * 2 + pad * 2 + s,
    hV = LH * 3 + pad * 2 + 4 * s
  const you = playerActive(),
    ct = you ? 'You command' : 'AI commander',
    cs = tch
      ? you
        ? 'Tap for the AI'
        : 'Tap a pad to play'
      : you
        ? 'Click here for the AI'
        : 'Click a pad to take over'
  const ic = you ? 'hand' : 'helm',
    icw = PX.iconSize(ic)[0]! * s,
    cW = Math.max(icw + 3 * s + tw(ct), tw(cs)) + pad * 2 + 2 * s,
    xc = Wr - cW - 5 * s,
    hCol = hW + (lbSz ? g3 + lbSz.h : 0)
  const xw = Math.round(W / 2 - wW / 2)
  let yc = y0,
    yw = y0
  if (xc < x0 + wS + g3) yc = y0 + hS + g3
  if (xw < x0 + wS + g3 || (yc === y0 && xw + wW > xc - g3) || yc !== y0)
    yw = Math.max(y0 + hS, yc + (yc === y0 || xw + wW > xc - g3 ? hCol : 0)) + g3
  const topH = Math.max(y0 + hS, yc + hCol, yw + hV) - y0
  R.hudTop = y0 + topH
  state.hud.length = 0
  state.hudHot = false
  drawWavePlate(hd, xw, yw, wW, hV, callable, wn, wp, sub, frac)
  drawCommandPlate(hd, xc, yc, cW, hW, you, ct, cs)
  state.plates.push({ id: 'wave', x: xw, y: yw, w: wW, h: hV })
  state.plates.push({ id: 'cmd', x: xc, y: yc, w: cW, h: hW })
  state.lbRect = null
  if (lbSz) {
    state.lbRect = drawBoardButton(hd, xc + cW - lbSz.w, yc + hW + g3)
    state.hud.push(state.lbRect)
    state.plates.push(state.lbRect)
    if (state.lbRect.hot) state.hudHot = true
  }
  return Math.max(y0 + topH, drawPreview(hd, xw, yw, wW, hV))
}
/** Draws the stats, wave and commander plates and returns the y where they end. */
function drawTopBar(
  hd: HudDraw,
  lbSz: ReturnType<typeof buttonSize> | null,
  goldPos: { x: number; y: number },
) {
  const { s, pad } = hd,
    [iL, iT] = R.safe
  const stats = [
    ['flame', '' + G.lives, state.hurt > 0 ? COLR.red : COLR.tx],
    [
      'coin',
      '' + Math.floor(state.goldShown),
      state.deny > 0 ? COLR.red : state.goldBump > 0 ? '#ffe2a0' : COLR.tx,
    ],
    ['skull', '' + G.slain, state.slainBump > 0.5 ? '#ffffff' : COLR.tx],
  ]
  let wS = pad
  for (const st of stats)
    wS += PX.iconSize(st[0]!)[0]! * s + 2 * s + Math.max(tw(st[1]!), tw('000')) + 6 * s
  wS += pad - 6 * s
  const hS = 10 * s + pad * 2 - 2 * s,
    x0 = 5 * s + iL,
    y0 = 5 * s + iT + state.insetTop
  drawStats(hd, stats, x0, y0, wS, hS, goldPos)
  return drawWaveAndCommand(hd, lbSz, x0, y0, wS, hS)
}
type SquareButton = (
  id: string,
  x: number,
  w: number,
  fn: () => void,
  tip: string,
  icon: (x: number, y: number, hot: boolean) => void,
  on?: boolean,
) => UiRect
function glyphIcon(c: CanvasRenderingContext2D, s: number, zb: number, g: string, col: string) {
  return (x: number, y: number) => {
    const k = Math.max(s, Math.floor(zb / 10))
    PX.text(c, g, x + zb / 2, y + Math.round(zb / 2 - 3.5 * k), k, col, { align: 'c' })
  }
}
function textIcon(c: CanvasRenderingContext2D, s: number, zb: number, t: string, col: string) {
  return (x: number, y: number) => {
    const k = Math.max(s, Math.floor(zb / 15))
    PX.text(c, t, x + zb / 2, y + Math.round((zb - PX.LINE * k) / 2) + k, k, col, { align: 'c' })
  }
}
function pauseBars(c: CanvasRenderingContext2D, zb: number) {
  return (x: number, y: number) => {
    const u = zb / 18
    c.fillStyle = COLR.tx
    if (G.paused) {
      for (let i = 0; i < 4; i++)
        c.fillRect(
          Math.round(x + (6.5 + i * 1.5) * u),
          Math.round(y + (5 + i) * u),
          Math.ceil(1.5 * u),
          Math.round((8 - 2 * i) * u),
        )
    } else {
      c.fillRect(
        Math.round(x + 6 * u),
        Math.round(y + 5 * u),
        Math.round(2.2 * u),
        Math.round(8 * u),
      )
      c.fillRect(
        Math.round(x + 9.8 * u),
        Math.round(y + 5 * u),
        Math.round(2.2 * u),
        Math.round(8 * u),
      )
    }
  }
}
function fullScreenCorners(c: CanvasRenderingContext2D, zb: number) {
  return (x: number, y: number) => {
    const u = Math.round(zb / 9),
      q = Math.round(zb / 5),
      f = isFull()
    c.fillStyle = COLR.tx
    for (const [ax, ay] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const cx = x + (ax ? zb - q - u : q),
        cy = y + (ay ? zb - q - u : q),
        ix = f ? (ax ? -1 : 1) : ax ? 1 : -1,
        iy = f ? (ay ? -1 : 1) : ay ? 1 : -1
      c.fillRect(cx, cy, u, u)
      c.fillRect(cx - ix * u, cy, u, u)
      c.fillRect(cx, cy - iy * u, u, u)
    }
  }
}
/** Returns the x after the sound button, which is wide until audio is unlocked. */
function drawSoundButton(hd: HudDraw, sq: SquareButton, xl: number, zb: number, rightW: number) {
  const { c, s, W, text, touch: tch, pad, LH, g3 } = hd,
    iR = R.safe[2]
  const on = AU.state.ready && !AU.state.muted,
    icn = on ? 'sound' : 'mute',
    k = Math.max(s, Math.floor(zb / 14)),
    [iw2, ih2] = PX.iconSize(icn),
    lbl = tch ? 'Tap for sound' : 'Click for sound',
    wl = iw2! * s + 3 * s + tw(lbl) + pad * 2
  const wide = !AU.state.ready && xl + wl + g3 + rightW + 5 * s + iR <= W
  state.soundRect = sq(
    'sound',
    xl,
    wide ? wl : zb,
    soundTap,
    AU.state.ready ? (AU.state.muted ? 'Sound is off (M)' : 'Sound is on (M)') : 'Sound',
    (x: number, y: number) => {
      if (wide) {
        PX.icon(c, icn, x + pad, y + Math.round((zb - ih2! * s) / 2), s, 0.85)
        text(lbl, x + pad + iw2! * s + 3 * s, y + Math.round((zb - LH) / 2) + s, COLR.tx)
      } else
        PX.icon(
          c,
          icn,
          x + Math.round((zb - iw2! * k) / 2),
          y + Math.round((zb - ih2! * k) / 2),
          k,
          AU.state.ready ? 1 : 0.8,
        )
    },
    !AU.state.ready,
  )
  xl += (wide ? wl : zb) + g3
  return xl
}
/** Returns the y above the button row, raised when the button does not fit in the row. */
function drawFollowButton(
  hd: HudDraw,
  yB: number,
  zb: number,
  hB: number,
  xl: number,
  xr: number,
  play: boolean,
) {
  const { s, plate, text, over, pad, g3, Wr } = hd
  let yUp = yB - g3
  if (CAM.man && play) {
    const lbl = isDesktop() ? 'Reset view' : 'Follow the fight',
      w = tw(lbl) + pad * 2,
      fits = xr - g3 - w >= xl,
      xf2 = fits ? xr - g3 - w : Wr - w - 5 * s,
      yf = fits ? yB + Math.round((zb - hB) / 2) : yB - g3 - hB,
      hotF = over(xf2, yf, w, hB)
    plate(xf2, yf, w, hB, hotF ? { bd: COLR.bdHi, bg: COLR.bg2 } : { bd: '#8a6a3a' })
    text(lbl, xf2 + pad, yf + pad - s, COLR.tx)
    state.followRect = {
      id: 'follow',
      x: xf2,
      y: yf,
      w,
      h: hB,
      hot: hotF,
      fn: () => {
        camReset()
        sfx('uiClick', CAM.x, CAM.z, 0.6)
      },
      hud: true,
    }
    state.hud.push(state.followRect)
    if (hotF) state.hudHot = true
    if (!fits) yUp = yf - g3
  } else state.followRect = null
  return yUp
}
/** Draws the bottom buttons and returns the y above them and their tooltip. */
function drawButtonRow(hd: HudDraw, yB: number, zb: number, hB: number) {
  const { c, s, plate, text, over, touch: tch, pad, g3, Wr } = hd,
    [iL] = R.safe
  let tipB = null as { x: number; tip: string } | null
  const sq: SquareButton = (id, x, w, fn, tip, icon, on) => {
    const r: UiRect = { id, x, y: yB, w, h: zb, fn, hud: true },
      hot = over(x, yB, w, zb),
      down = state.press === id,
      dy = down ? s : 0
    state.hud.push(r)
    if (hot) {
      state.hudHot = true
      tipB = { x: x + w / 2, tip }
    }
    plate(
      x,
      yB + dy,
      w,
      zb,
      hot || down ? { bd: COLR.bdHi, bg: COLR.bg2 } : on ? { bd: '#8a6a3a' } : {},
    )
    icon(x, yB + dy, hot || down)
    return r
  }
  const play = G.phase === 'play' || G.phase === 'defeat',
    nR = fullscreenOK() && tch ? 3 : 2,
    rightW = nR * zb + (nR - 1) * g3
  let xl = 5 * s + iL
  sq(
    'pause',
    xl,
    zb,
    togglePause,
    G.paused ? 'Resume (P)' : 'Pause (P)',
    pauseBars(c, zb),
    G.paused,
  )
  xl += zb + g3
  sq(
    'speed',
    xl,
    zb,
    cycleSpeed,
    'Speed (Tab)',
    textIcon(c, s, zb, G.speed + 'x', G.speed > 1 ? COLR.amber : COLR.tx),
    G.speed > 1,
  )
  xl += zb + g3
  xl = drawSoundButton(hd, sq, xl, zb, rightW)
  let xr = Wr - 5 * s - zb
  const cur = camZoomNow()
  if (nR === 3) {
    sq('full', xr, zb, toggleFull, 'Full screen', fullScreenCorners(c, zb), false)
    xr -= zb + g3
  }
  sq(
    'zin',
    xr,
    zb,
    () => camZoomBy(1.5),
    'Zoom in (+)',
    glyphIcon(c, s, zb, '+', cur < 2.99 ? COLR.tx : '#5a5448'),
    false,
  )
  xr -= zb + g3
  sq(
    'zout',
    xr,
    zb,
    () => camZoomBy(1 / 1.5),
    'Zoom out (-)',
    glyphIcon(c, s, zb, '-', cur > camZoomMin() + 0.01 ? COLR.tx : '#5a5448'),
    false,
  )
  let yUp = drawFollowButton(hd, yB, zb, hB, xl, xr, play)
  if (tipB && !tch) {
    const w = tw(tipB.tip) + pad * 2,
      x = clamp(Math.round(tipB.x - w / 2), 4 * s + iL, Wr - w - 4 * s)
    plate(x, yB - g3 - hB, w, hB, { bd: COLR.bdHi })
    text(tipB.tip, x + pad, yB - g3 - hB + pad - s, COLR.tx)
    yUp = Math.min(yUp, yB - g3 - hB - g3)
  }
  return yUp
}
function wrap(str: string, maxW: number) {
  const out: string[] = []
  let cur2 = ''
  for (const wd of str.split(' ')) {
    const t = cur2 ? cur2 + ' ' + wd : wd
    if (cur2 && tw(t) > maxW) {
      out.push(cur2)
      cur2 = wd
    } else cur2 = t
  }
  if (cur2) out.push(cur2)
  return out
}
function drawPausedPlate(hd: HudDraw, yUp: number) {
  const { c, s, W, plate, pad, g3 } = hd
  if (G.paused) {
    const k = s + 1,
      t1 = 'Paused',
      w = PX.measure(t1) * k + pad * 4,
      h = PX.LINE * k + pad * 2
    plate(Math.round(W / 2 - w / 2), yUp - h, w, h, { bd: COLR.bdHi })
    PX.text(c, t1, W / 2, yUp - h + pad, k, COLR.amber, { align: 'c' })
    yUp -= h + g3
  }
  return yUp
}
function drawMonsterTip(
  hd: HudDraw,
  tipState: NonNullable<UIState['tip']>,
  yUp: number,
  boxW: number,
) {
  const { c, s, plate, text, pad, LH, Wr } = hd,
    [iL] = R.safe
  const d = MON[tipState.type],
    a = sat(Math.min(tipState.t * 4, (5.2 - tipState.t) * 2)),
    head = (d!.boss ? 'Boss: ' : tipState.jam ? '' : 'New: ') + d!.name,
    lines = wrap((tipState.jam ? d!.jamTip : d!.tip)!, Math.min(boxW - pad * 2, 46 * 6 * s))
  let w = tw(head)
  for (const l of lines) w = Math.max(w, tw(l))
  w += pad * 2
  const h = LH * (lines.length + 1) + pad * 2 - s,
    x = Math.round((iL + Wr - w) / 2),
    y = yUp - h
  c.globalAlpha = a
  plate(x, y, w, h, { bd: d!.boss ? COLR.ember : '#8a6a3a' })
  text(head, x + w / 2, y + pad - s, COLR.amber, { align: 'c' })
  lines.forEach((l, k) => text(l, x + w / 2, y + pad - s + (k + 1) * LH, COLR.tx, { align: 'c' }))
  c.globalAlpha = 1
}
function drawControlsHint(hd: HudDraw, yUp: number, boxW: number) {
  const { c, s, plate, text, touch: tch, pad, LH, Wr } = hd,
    [iL] = R.safe
  const first = state.titleT < 16,
    a = tch
      ? sat(
          Math.min(
            state.titleT - 7.2,
            first ? 1 : 3 - state.moved,
            state.manual && !first ? 0 : 1,
            62 - state.titleT,
          ),
        )
      : sat(
          Math.min(
            state.titleT - 7.2,
            3 -
              Math.min(state.moved, state.idle > 20 ? state.moved : 0) +
              (state.titleT < 18 ? 8 : 0),
          ),
        )
  if (a > 0.02 && !state.menu && !G.paused) {
    const parts = tch
      ? ['Tap a pad to build', 'Drag to look around', 'Pinch or double-tap to zoom']
      : [
          'Click a pad to build',
          '1-4 pick a tower',
          'Space calls the next wave',
          'Wheel zooms, drag moves the view',
        ]
    let lines = [parts.join(' · ')]
    if (tw(lines[0]!) + pad * 2 > boxW) {
      lines = parts.length > 3 ? [parts.slice(0, 2).join(' · '), parts.slice(2).join(' · ')] : parts
      if (lines.some((l) => tw(l) + pad * 2 > boxW)) lines = parts
    }
    let w = 0
    for (const l of lines) w = Math.max(w, tw(l))
    w += pad * 2
    const h = LH * lines.length + pad * 2 - s,
      hx = Math.round((iL + Wr - w) / 2),
      hy = yUp - h
    if (w <= boxW) {
      c.globalAlpha = a
      plate(hx, hy, w, h)
      lines.forEach((l, k) => text(l, hx + w / 2, hy + pad - s + k * LH, COLR.dim, { align: 'c' }))
      c.globalAlpha = 1
    }
  }
}
function drawCoins(c: CanvasRenderingContext2D, s: number, goldPos: { x: number; y: number }) {
  for (let i = state.coins.length - 1; i >= 0; i--) {
    const q = state.coins[i]
    q!.t += R.frameDt!
    const u = sat(q!.t / q!.T),
      e = u * u * (3 - 2 * u),
      a = 1 - e
    const px = a * a * q!.sx + 2 * a * e * q!.cx + e * e * goldPos.x,
      py = a * a * q!.sy + 2 * a * e * q!.cy + e * e * goldPos.y
    PX.icon(
      c,
      'coin',
      Math.round(px - 4 * s * 0.75),
      Math.round(py - 4 * s * 0.75),
      Math.max(2, s - 1),
      1,
    )
    if (u >= 1) {
      state.goldShown = Math.min(G.gold, state.goldShown + q!.value)
      state.goldBump = 1
      sfx('coin', CAM.x, CAM.z, 0.35, rnd())
      state.coins.splice(i, 1)
    }
  }
}
function drawBanner(hd: HudDraw, hudEnd: number) {
  const { c, s, W, H, plate, pad, Wr } = hd,
    [iL] = R.safe
  if (state.msg) {
    const m = state.msg
    m.t += R.frameDt!
    const a = sat(Math.min(m.t * 3, (m.dur - m.t) * 2))
    if (m.t >= m.dur) state.msg = null
    else {
      let sc = s + (m.big ? 2 : 1)
      while (sc > 2 && PX.measure(m.text) * sc + pad * 4 > Wr - iL - 6 * s) sc--
      const w = PX.measure(m.text) * sc + pad * 4,
        h = PX.LINE * sc + pad * 2
      c.globalAlpha = a
      const yb = Math.max(Math.round(H * 0.2), hudEnd + 4 * s)
      plate(Math.round(W / 2 - w / 2), yb, w, h, { bd: m.big ? COLR.ember : COLR.bdHi })
      PX.text(c, m.text, W / 2, yb + pad, sc, m.big ? '#ffd9a8' : COLR.tx, { align: 'c' })
      c.globalAlpha = 1
    }
  }
}
let hotMenuButton: UiRect | null = null
function menuButton(
  hd: HudDraw,
  m: UiMenu,
  bx: number,
  by: number,
  bw2: number,
  bh2: number,
  id: string,
  enabled: boolean,
  fn: (() => void) | null,
  kind: string | null,
  on?: boolean,
) {
  const { s, plate, over } = hd
  const ov = over(bx, by, bw2, bh2) && !state.gp.active,
    focused = state.gp.active && state.btns.length === m.focus
  const b: UiRect = { id, fn, kind, x: bx, y: by, w: bw2, h: bh2 }
  state.btns.push(b)
  if (ov) hotMenuButton = b
  const down = state.press === id,
    lit = ov || focused || on || down
  plate(bx, by + (down ? s : 0), bw2, bh2, {
    bg: lit ? COLR.bg2 : 'rgba(16,18,27,0.96)',
    bd: lit ? COLR.bdHi : enabled ? COLR.bd : '#3a342c',
    hi: lit ? 'rgba(232,176,74,0.18)' : null,
  })
  return { lit, dy: down ? s : 0 }
}
function placeMenu(
  hd: HudDraw,
  m: UiMenu,
  p: { x: number; y: number },
  hudEnd: number,
  wP: number,
  hP: number,
) {
  const { s, H, Wr } = hd,
    [iL, , , iB] = R.safe,
    Hb = H - iB
  // R.hudTop is where the HUD ends without the preview, so the preview coming or going moves no menu.
  // `drop` is kept so a pushed menu holds its distance from the pad going up and can leave the screen with it. Going down, the pad catches up with it.
  m.extra ??= (hudEnd - R.hudTop!) / s
  const end = R.hudTop! + m.extra * s,
    top = Math.min(end + 4 * s, Hb - hP - 4 * s),
    usual = p.y + 26 * s,
    below = p.y - hP - 7 * s < end + 2 * s && usual + hP < Hb - 4 * s
  m.drop ??= below && m.extra > 0 ? Math.max(0, top - Math.round(usual)) / s : 0
  return [
    clamp(Math.round(p.x - wP / 2), 4 * s + iL, Wr - wP - 4 * s),
    below
      ? Math.max(Math.round(usual), Math.min(top, Math.round(usual + m.drop * s)))
      : clamp(Math.round(p.y - hP - 7 * s), top, Hb - hP - 4 * s),
  ]
}
function drawBuildMenu(hd: HudDraw, m: UiMenu, p: { x: number; y: number }, hudEnd: number) {
  const { c, s, plate, text, touch: tch, LH, mp } = hd
  const bwid = 31 * s,
    bh = 35 * s,
    gapb = 3 * s,
    rowW = 4 * bwid + 3 * gapb
  let lit = null
  const fk = state.gp.active ? TOWER_KINDS[m.focus % 4] : null
  const lines = (k: string | null) =>
    k
      ? [TOWER[k]!.name].concat(TOWER[k]!.desc)
      : tch
        ? ['Choose a tower', 'Tap one to see what it does,', 'then tap it again to build.']
        : ['Choose a tower', 'Hover or press 1 to 4', 'to see what each does.']
  let textW = tw('Tap again to build')
  for (const k of ([null] as (string | null)[]).concat(TOWER_KINDS))
    for (const l of lines(k)) textW = Math.max(textW, tw(l))
  const wP = Math.max(rowW, textW) + mp * 2,
    hP = mp * 2 + LH + 3 * s + bh + 4 * s + LH * 3 + 2 * s + (tch ? LH + s : 0),
    [px, py] = placeMenu(hd, m, p, hudEnd, wP, hP)
  state.menuRect = { x: px!, y: py!, w: wP, h: hP }
  plate(px!, py!, wP, hP)
  text('Build here', px! + mp, py! + mp - s, COLR.amber)
  const bx0 = px! + Math.round((wP - rowW) / 2),
    by = py! + mp + LH + 3 * s
  TOWER_KINDS.forEach((kind, i) => {
    const d = TOWER[kind],
      cost = buildCost(kind),
      can = G.gold >= cost,
      bx = bx0 + i * (bwid + gapb)
    const r = menuButton(
      hd,
      m,
      bx,
      by,
      bwid,
      bh,
      'b' + kind,
      can,
      () => {
        if (state.touch && m.sel !== kind) {
          m.sel = kind
          sfx('uiHover', m.pad.x, m.pad.z, 0.8)
        } else doBuild(m.pad, kind)
      },
      kind,
      m.sel === kind,
    )
    const [iw] = PX.iconSize(d!.icon)
    PX.icon(c, d!.icon, bx + Math.round((bwid - iw! * s) / 2), by + 6 * s + r.dy, s, can ? 1 : 0.45)
    if (!tch) text('' + (i + 1), bx + 3 * s, by + 2 * s + r.dy, COLR.dim)
    const cw2 = 8 * s + 2 * s + tw('' + cost),
      cx0 = bx + Math.round((bwid - cw2) / 2)
    PX.icon(c, 'coin', cx0, by + bh - LH - 3 * s + r.dy, s, can ? 1 : 0.5)
    text('' + cost, cx0 + 10 * s, by + bh - LH - 3 * s + r.dy, can ? COLR.amber : COLR.red)
    if (r.lit) lit = kind
  })
  const ls = lines(lit || fk!),
    ty = by + bh + 4 * s
  text(ls[0]!, px! + mp, ty, lit || fk ? COLR.tx : COLR.dim)
  text(ls[1]!, px! + mp, ty + LH + s, COLR.dim)
  if (ls[2]) text(ls[2], px! + mp, ty + LH * 2 + s, COLR.dim)
  if (tch && m.sel) {
    const can = G.gold >= buildCost(m.sel)
    text(
      can ? 'Tap again to build' : 'Not enough gold yet',
      px! + mp,
      ty + LH * 3 + 2 * s,
      can ? COLR.amber : COLR.red,
    )
  }
}
/** Sizes, places and draws a tower's menu plate with its name, level and stats. */
function drawTowerPlate(
  hd: HudDraw,
  m: UiMenu,
  t: Tower,
  p: { x: number; y: number },
  hudEnd: number,
  contentW: number,
  rowsH: number,
) {
  const { s, plate, text, LH, mp } = hd,
    d = t.def,
    st = statLine(d, t.lvl, t.kind),
    lvl = 'Lv ' + (t.lvl + 1) + '/4'
  const wP = Math.max(contentW, tw(d.name) + 6 * s + tw(lvl), tw(st)) + mp * 2,
    hP = mp * 2 + rowsH,
    [px, py] = placeMenu(hd, m, p, hudEnd, wP, hP)
  const rect = { x: px!, y: py!, w: wP, h: hP }
  state.menuRect = rect
  plate(px!, py!, wP, hP)
  text(d.name, px! + mp, py! + mp - s, COLR.amber)
  text(lvl, px! + wP - mp, py! + mp - s, COLR.dim, { align: 'r' })
  text(st, px! + mp, py! + mp + LH + s, COLR.tx)
  return rect
}
function drawPathMenu(
  hd: HudDraw,
  m: UiMenu,
  t: Tower,
  p: { x: number; y: number },
  hudEnd: number,
) {
  const { c, s, text, touch: tch, LH, mp } = hd
  const P = TOWER_PATHS[t.kind],
    refund = Math.round(t.spent * 0.6),
    ready = t.state === 'active',
    iw9 = 9 * s,
    bh = (tch ? 24 : 15) * s,
    by0 = Math.round((bh - LH) / 2)
  const sl = m.sellArm ? 'Confirm +' + refund : 'Sell +' + refund
  let lit = null
  const fkey = state.gp.active && m.focus < 2 ? m.focus : null
  const label = (p: TowerPath) => (tch ? '' : P!.indexOf(p) + 1 + ' ') + p.short,
    bwp =
      Math.max(...P!.map((p) => tw(label(p)) + 8 * s + tw('' + upgradeCost(t, P!.indexOf(p))))) +
      12 * s
  const info = (i: number | null) => {
    if (i === null)
      return tch
        ? ['Level 4: pick a path.', 'Tap one to see it,', 'then tap it again to buy.']
        : ['Level 4: pick a path.', 'Hover one to see it,', 'or press 1 or 2.']
    const p = P![i]
    return [p!.desc[0], p!.desc[1], statLine(PATH_DEF[p!.key]!, 3, t.kind)]
  }
  let textW = 0
  for (const i of [null, 0, 1]) for (const l of info(i)) textW = Math.max(textW, tw(l!))
  const contentW = Math.max(bwp * 2 + 3 * s, textW),
    rowsH = LH * 5 + 8 * s + bh * 2 + 3 * s,
    { x: px, y: py, w: wP } = drawTowerPlate(hd, m, t, p, hudEnd, contentW, rowsH)
  const by = py! + mp + LH * 5 + 8 * s,
    bwf = Math.floor((wP - mp * 2 - 3 * s) / 2)
  P!.forEach((p, i) => {
    const pc = upgradeCost(t, i),
      can = ready && G.gold >= pc!,
      bx = px! + mp + i * (bwf + 3 * s)
    const r = menuButton(
      hd,
      m,
      bx,
      by,
      bwf,
      bh,
      'path' + i,
      can,
      () => {
        if (state.touch && m.psel !== i) {
          m.psel = i
          sfx('uiHover', t.x, t.z, 0.8)
        } else doUpgrade(t, i)
      },
      null,
      m.psel === i,
    )
    if (r.lit && (!tch || m.psel === i)) lit = i
    const lw = tw(label(p)) + 3 * s + 8 * s + tw('' + pc),
      lx = bx + Math.round((bwf - lw) / 2)
    text(label(p), lx, by + by0 + r.dy, can ? COLR.tx : COLR.dim)
    const cx0 = lx + tw(label(p)) + 3 * s
    PX.icon(c, 'coin', cx0, by + by0 + r.dy, s, can ? 1 : 0.5)
    text('' + pc, cx0 + 10 * s, by + by0 + r.dy, can ? COLR.amber : COLR.red)
  })
  const vi = lit !== null ? lit : m.psel !== null ? m.psel : fkey
  m.pview = vi
  const ls = info(vi),
    iy = py! + mp + LH * 2 + 4 * s
  text(ls[0]!, px! + mp, iy, vi === null ? COLR.amber : COLR.tx)
  text(ls[1]!, px! + mp, iy + LH, COLR.dim)
  text(ls[2]!, px! + mp, iy + LH * 2, vi === null ? COLR.dim : COLR.ok)
  const sy = by + bh + 3 * s,
    r = menuButton(
      hd,
      m,
      px! + mp + bwf + 3 * s,
      sy,
      bwf,
      bh,
      'sell',
      true,
      () => {
        if (!m.sellArm) {
          m.sellArm = true
          sfx('uiHover', t.x, t.z, 0.8)
        } else {
          buzz(16)
          doSell(t)
        }
      },
      null,
      m.sellArm,
    )
  PX.icon(c, 'sell', px! + mp + bwf + 7 * s, sy + by0 + r.dy, s)
  text(sl, px! + mp + bwf + 7 * s + iw9 + 3 * s, sy + by0 + r.dy, m.sellArm ? COLR.ember : COLR.tx)
  text(t.kills + ' kills', px! + mp, sy + by0, COLR.dim)
}
function drawUpgradeMenu(
  hd: HudDraw,
  m: UiMenu,
  t: Tower,
  p: { x: number; y: number },
  hudEnd: number,
) {
  const { c, s, text, touch: tch, LH, mp } = hd
  const d = t.def,
    maxed = t.lvl >= 3,
    upc = upgradeCost(t),
    can = !maxed && G.gold >= upc! && t.state === 'active',
    refund = Math.round(t.spent * 0.6),
    L1 = t.lvl + 1
  m.pview = null
  const ul = maxed ? 'Max level' : 'Upgrade ' + upc,
    sl = m.sellArm ? 'Confirm +' + refund : 'Sell +' + refund,
    iw9 = 9 * s,
    bw3 = Math.max(tw(ul), tw(sl), tw('Confirm +' + refund)) + iw9 + 11 * s,
    bh = (tch ? 24 : 15) * s,
    by0 = Math.round((bh - LH) / 2)
  const nx = maxed ? t.kills + ' kills' : 'Next: ' + statLine(d, L1, t.kind).toLowerCase()
  const contentW = Math.max(bw3 * 2 + 3 * s, tw(nx)),
    rowsH = LH * 3 + 6 * s + bh,
    { x: px, y: py, w: wP } = drawTowerPlate(hd, m, t, p, hudEnd, contentW, rowsH)
  text(nx, px! + mp, py! + mp + LH * 2 + 2 * s, maxed ? COLR.dim : COLR.ok)
  const by = py! + mp + LH * 3 + 6 * s,
    bwf = Math.floor((wP - mp * 2 - 3 * s) / 2)
  let r = menuButton(hd, m, px! + mp, by, bwf, bh, 'up', can, () => doUpgrade(t), null, false)
  PX.icon(c, 'upgrade', px! + mp + 4 * s, by + by0 + r.dy, s, can ? 1 : 0.4)
  text(
    ul,
    px! + mp + 4 * s + iw9 + 3 * s,
    by + by0 + r.dy,
    can ? COLR.tx : maxed ? COLR.dim : COLR.red,
  )
  r = menuButton(
    hd,
    m,
    px! + mp + bwf + 3 * s,
    by,
    bwf,
    bh,
    'sell',
    true,
    () => {
      if (!m.sellArm) {
        m.sellArm = true
        sfx('uiHover', t.x, t.z, 0.8)
      } else {
        buzz(16)
        doSell(t)
      }
    },
    null,
    m.sellArm,
  )
  PX.icon(c, 'sell', px! + mp + bwf + 7 * s, by + by0 + r.dy, s)
  text(sl, px! + mp + bwf + 7 * s + iw9 + 3 * s, by + by0 + r.dy, m.sellArm ? COLR.ember : COLR.tx)
}
function drawMenu(hd: HudDraw, hudEnd: number) {
  const { c } = hd
  state.menuRect = null
  if (state.menu && G.phase === 'play') {
    const m = state.menu,
      p = proj(m.pad.x, m.pad.y + (m.tower ? Math.min(3.6, m.tower.mounts.top) : 1.2), m.pad.z),
      a = sat(m.t * 8)
    c.globalAlpha = a
    if (!m.tower) drawBuildMenu(hd, m, p, hudEnd)
    else if (m.tower.lvl === 2) drawPathMenu(hd, m, m.tower, p, hudEnd)
    else drawUpgradeMenu(hd, m, m.tower, p, hudEnd)
    c.globalAlpha = 1
  }
}
function drawArmedTip(hd: HudDraw, armed: string) {
  const { s, W, H, plate, text, pad, LH } = hd
  const l = TOWER[armed]!.name + ': click a pad',
    w = tw(l) + pad * 2
  const xx = clamp(state.mx + 10 * s, 2 * s, W - w - 2 * s),
    yy = clamp(state.my + 10 * s, 2 * s, H - LH - pad * 2)
  plate(xx, yy, w, LH + pad * 2 - s, { bd: COLR.bdHi })
  text(l, xx + pad, yy + pad - s, COLR.tx)
}
function drawTitle(hd: HudDraw, zb: number) {
  const { c, s, W, H, plate, text, pad, LH, Wr } = hd,
    [iL, , , iB] = R.safe,
    Hb = H - iB
  const a = sat(Math.min((state.titleT - 0.4) * 1.5, (6.6 - state.titleT) * 1.2))
  if (a > 0) {
    const sc = s * 2,
      t1 = 'Cinderwatch',
      full = G.B.bio.name + ' · The commander plays until you take over.',
      t2 =
        tw(full) + pad * 4 > Wr - iL - 6 * s
          ? [G.B.bio.name, 'The commander plays', 'until you take over.']
          : [full]
    if (G.best > 5) t2.push('Best run: ' + wavesText(G.best) + ' cleared')
    let w = PX.measure(t1) * sc
    for (const l of t2) w = Math.max(w, tw(l))
    w += pad * 4
    const h = PX.LINE * sc + LH * t2.length + pad * 2 + 2 * s,
      yy = Hb - h - 12 * s - zb
    c.globalAlpha = a
    plate(Math.round(W / 2 - w / 2), yy, w, h)
    state.plates.push({ id: 'title', x: Math.round(W / 2 - w / 2), y: yy, w, h })
    PX.text(c, t1, W / 2, yy + pad, sc, '#ffd9a8', { align: 'c' })
    t2.forEach((l, k) =>
      text(
        l,
        W / 2,
        yy + pad + PX.LINE * sc + s + k * LH,
        k === 0 && t2.length > 1 ? COLR.tx : COLR.dim,
        { align: 'c' },
      ),
    )
    c.globalAlpha = 1
  }
}

export function draw() {
  const c = state.ctx
  if (!c) return
  const plate = (x: number, y: number, w: number, h: number, o?: PlateOpts) =>
    plateOn(c, x, y, w, h, o)
  const text = (str: string, x: number, y: number, col?: string, o?: PxOpts) =>
    textOn(c, str, x, y, col, o)
  const s = state.s,
    W = R.dw,
    H = R.dh,
    pad = 5 * s,
    LH = PX.LINE * s
  c.clearRect(0, 0, W, H)
  state.btns.length = 0
  hotMenuButton = null
  drawUpgradeCues(c, s, W, H)
  drawHealthBars(c, W, H, LH)
  const [iL, , iR, iB] = R.safe,
    Wr = W - iR,
    Hb = H - iB,
    tch = state.touch,
    mouse = state.inside && !tch && !state.panning
  const over = (x: number, y: number, w: number, h: number) =>
    mouse && state.mx >= x && state.mx <= x + w && state.my >= y && state.my <= y + h
  const hd: HudDraw = {
    c,
    s,
    W,
    H,
    pad,
    LH,
    Wr,
    g3: 3 * s,
    mp: 6 * s,
    safe: R.safe,
    touch: tch,
    dpr: R.dpr || 1,
    colr: COLR,
    plate,
    text,
    tw,
    over,
    click: () => sfx('uiClick', CAM.x, CAM.z, 0.8),
    challenge: CHALLENGE ? challengeText(CHALLENGE).toUpperCase() : '',
    cleared:
      screenUp(SCREEN) && SCREEN.kind === 'cleared'
        ? {
            name: battlefieldLabel(G.B.bio.name, G.level + 1),
            next: battlefieldLabel(biomeFor(G.boardIndex!)!.name, G.level + 2),
            slain: '' + TOTALS.slain,
            lives: TOTALS.livesLost + ' / ' + G.maxLives,
            gold: '' + TOTALS.gold,
            time: clock(TOTALS.time),
            ai: !playerActive(),
            left: countdownLeft(SCREEN),
            blocks: countdownBlocks(SCREEN),
          }
        : null,
  }
  if (overScreenUp()) {
    c.clearRect(0, 0, W, H)
    state.btns.length = 0
    state.hud.length = 0
    state.plates.length = 0
    state.lbRect = null
    state.waveRect = null
    state.cmdRect = null
    state.followRect = null
    state.menuRect = null
    state.hotBtn = null
    const rects = drawModal(hd) || []
    state.hud.push(...rects)
    state.hudHot = rects.some((r) => r.hot && r.id !== 'lb-backdrop')
    return
  }
  const titleOn = state.titleT < 7 && !state.menu,
    lbSz = titleOn && boardLoaded() ? buttonSize(hd) : null
  state.plates.length = 0
  const goldPos = { x: 0, y: 0 }
  const hudEnd = drawTopBar(hd, lbSz, goldPos)
  const dpr = R.dpr || 1,
    hB = LH + pad * 2 - s,
    zb = tch ? Math.max(22 * s, Math.round(40 * dpr)) : hB,
    yB = Hb - zb - 5 * s
  let yUp = drawButtonRow(hd, yB, zb, hB)
  const boxW = Wr - iL - 10 * s
  yUp = drawPausedPlate(hd, yUp)
  if (state.tip && !state.menu) drawMonsterTip(hd, state.tip, yUp, boxW)
  else drawControlsHint(hd, yUp, boxW)
  drawCoins(c, s, goldPos)
  drawBanner(hd, hudEnd)
  drawMenu(hd, hudEnd)
  if (hotMenuButton !== state.hotBtn && hotMenuButton) sfx('uiHover', CAM.x, CAM.z, 0.5)
  state.hotBtn = hotMenuButton
  if (state.armed && mouse && G.phase === 'play') drawArmedTip(hd, state.armed)
  if (titleOn) drawTitle(hd, zb)
  const mr = drawModal(hd)
  if (mr) {
    state.btns.length = 0
    state.hud.length = 0
    state.hud.push(...mr)
    state.hudHot = mr.some((r) => r.hot && r.id !== 'lb-backdrop')
  }
  if (HASH.fps) {
    text(R.fpsText || '', 6 * s + iL, Hb - 30 * s, COLR.ok, { outline: COLR.dark })
  }
}
