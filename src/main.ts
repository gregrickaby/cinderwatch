import * as THREE from 'three'
import { SCORE } from './command-score'
import { C, HASH, damp, isDesktop, lerp, mulC, rnd, rr, sat, smooth, swapRemove } from './util'
import { COL, L_CLOTH, L_METAL, L_WOOD, SH } from './gfx'
import { R, initRenderer, renderFrame, resizeRenderer } from './post'
import { BIOME, BIOMES } from './biome'
import { BH } from './layout'
import { BOARD_STEPS, MAT, buildBoardSteps, initMaterials } from './terrain'
import { _upv } from './props'
import {
  FX,
  LT,
  collectMistLights,
  endFX,
  fxPart,
  fxSmoke,
  fxTimed,
  initFX,
  initLights,
  updateFX,
  updateLights,
  updateTorchLights,
} from './fx'
import { createLoader, paintGap } from './loading'
import { initWeather } from './weather'
import { PartBatch, beginParts, endParts, initKits, updateDebris } from './rig'
import { G, TOWER, TOWER_KINDS, TOWER_PATHS, updateProjectiles, upgradeCost } from './towers'
import { MON, drawFootman, drawMonster, hitMonster, spawnMonster, updateUnits } from './monsters'
import {
  AI,
  WPL,
  activateBoard,
  aiThink,
  beginBattle,
  buildTower,
  continueSaved,
  savedRun,
  sellTower,
  setPhase,
  takeStart,
  updatePhase,
  updateWaves,
  upgradeTower,
} from './game'
import { buildCost } from './economy'
import { rewardMode } from './rewards'
import * as PX from './pixelfont'
import * as UI from './ui'
import { lbState, loadBoard } from './leaderboard-hud'
import type { MusicKind } from './screen-music'
import {
  SCREEN,
  SCREEN_CFG,
  TOTALS,
  offerContinue,
  screenUp,
  screensOn,
  showScreen,
  tickScreen,
} from './screens'
import * as AU from './audio'
import { CAM } from './cam-state'
import { camZoomAt } from './camera'
import './flora'
import './bestiary'
import type { Board, Phase, RGB, TorchCand, Vec3 } from './types'

const _cr = new THREE.Vector3(),
  _cu = new THREE.Vector3(),
  _cd = new THREE.Vector3(),
  _ct = new THREE.Vector3()
function applyCamera() {
  const cam = R.cam,
    e = CAM.elev,
    sy = Math.sin(CAM.yaw),
    cy = Math.cos(CAM.yaw)
  _cd.set(Math.cos(e) * sy, Math.sin(e), Math.cos(e) * cy)
  _cr.set(cy, 0, -sy)
  _cu.set(-Math.sin(e) * sy, Math.cos(e), -Math.sin(e) * cy)
  const aspect = R.dw / R.dh,
    base = Math.max(R.viewH, lerp(R.fitTall, R.fitW, smooth(0.62, 1.15, aspect)) / aspect),
    vh = base / CAM.zoom
  CAM.base = base
  CAM.aspect = aspect
  R.px = vh / R.ih
  R.viewW = vh * aspect
  R.dofScale = base / R.viewH / CAM.zoom
  const shk = isDesktop() ? 0 : 1
  _ct
    .set(CAM.x, CAM.y, CAM.z)
    .addScaledVector(_cr, FX.shakeX * shk)
    .addScaledVector(_cu, FX.shakeY * shk - R.shiftY + ((R.hudTop || 0) / R.dh) * vh * 0.5)
  const u = _ct.dot(_cr),
    v = _ct.dot(_cu),
    us = Math.round(u / R.px) * R.px,
    vs = Math.round(v / R.px) * R.px
  R.sub.set((u - us) / R.px, (v - vs) / R.px)
  R.ditherOfs.set(((Math.round(us / R.px) % 8) + 8) % 8, ((Math.round(vs / R.px) % 8) + 8) % 8)
  _ct.addScaledVector(_cr, us - u).addScaledVector(_cu, vs - v)
  cam.left = (-vh * aspect) / 2
  cam.right = (vh * aspect) / 2
  cam.top = vh / 2
  cam.bottom = -vh / 2
  cam.near = 1
  cam.far = 210
  cam.position.copy(_ct).addScaledVector(_cd, CAM.dist)
  cam.up.set(0, 1, 0)
  cam.lookAt(_ct)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld(true)
  R.focusZ = CAM.dist
  R.dofD = (BH - _ct.x) * _cd.x - _ct.y * _cd.y + (BH - _ct.z) * _cd.z
}
function updateCamera(dt: number) {
  const fixed = isDesktop() && !CAM.man
  let wx = 0,
    wz = 0,
    ws = 7,
    boss = false
  if (!fixed && (G.phase === 'play' || G.phase === 'defeat')) {
    for (const m of G.mons) {
      if (m.dead || (!m.vis && !m.fly)) continue
      let w = 1 + 2.5 * m.prog
      if (m.foe) w *= 2.4
      if (m.flash > 0) w *= 1.5
      if (m.def.boss) {
        w *= 16
        boss = true
      }
      wx += m.x * w
      wz += m.z * w
      ws += w
    }
    for (const t of G.towers)
      if (t.recent > 5) {
        const w = Math.min(4, t.recent / 20)
        wx += t.x * w
        wz += t.z * w
        ws += w
      }
  }
  let tx = wx / ws,
    tz = wz / ws
  const l = Math.hypot(tx, tz),
    lim = lerp(10.5, 6.5, smooth(0.62, 1.15, CAM.aspect))
  if (l > lim) {
    tx *= lim / l
    tz *= lim / l
  }
  const away = G.phase === 'clear' || G.phase === 'crumble' || G.phase === 'rise'
  if (away) {
    tx = 0
    tz = 0
  }
  CAM.fx = damp(CAM.fx, tx, 0.9, dt)
  CAM.fz = damp(CAM.fz, tz, 0.9, dt)
  CAM.sx = damp(CAM.sx, CAM.fx, 0.8, dt)
  CAM.sz = damp(CAM.sz, CAM.fz, 0.8, dt)
  if (away) {
    CAM.man = false
    CAM.za = null
  }
  if (CAM.za) {
    const a = CAM.za,
      z0 = CAM.man ? CAM.mzoom : CAM.zoom,
      r = a.to / z0
    camZoomAt(Math.pow(r, 1 - Math.exp(-dt * (a.rate || 9))), a.px, a.py)
    if (Math.abs(Math.log(a.to / CAM.mzoom)) < 0.012 || Math.abs(CAM.mzoom - z0) < 1e-5)
      CAM.za = null
  }
  if (CAM.man) {
    CAM.x = CAM.sx = CAM.mx
    CAM.z = CAM.sz = CAM.mz
    CAM.zoom = CAM.mzoom
  } else {
    CAM.x = CAM.sx
    CAM.z = CAM.sz
    const zt = away ? 0.62 : fixed ? 1 : G.phase === 'defeat' ? 0.92 : boss ? 1.14 : 1
    CAM.zoom = damp(CAM.zoom, zt, zt < CAM.zoom ? 1.1 : 0.7, dt)
  }
  CAM.y = damp(CAM.y, away ? -2.2 : 0.4, 1, dt)
  const lk = window.__cw && window.__cw.lock
  if (lk) {
    CAM.x = lk[0]!
    CAM.z = lk[1]!
    CAM.zoom = lk[2] || 1
  }
}

const _mm = new THREE.Matrix4(),
  _mq = new THREE.Quaternion(),
  _mv = new THREE.Vector3(),
  _ms = new THREE.Vector3(1, 1, 1),
  _torch: TorchCand[] = []
function lavaSpray(f: NonNullable<Board['fallAt']>, dt: number) {
  const ax = Math.abs(f.oz),
    az = Math.abs(f.ox)
  if (rnd() < dt * 9) {
    const tau = rr(0.1, 1.1),
      o = f.ext + f.v0 * tau,
      sd = rr(-0.8, 0.8) * f.w
    fxPart(
      f.x + f.ox * o + ax * sd,
      f.y - 4.5 * tau * tau,
      f.z + f.oz * o + az * sd,
      f.ox * rr(0.2, 1.2) + rr(-0.4, 0.4),
      rr(0.2, 1.6),
      f.oz * rr(0.2, 1.2) + rr(-0.4, 0.4),
      rr(0.6, 1.3),
      rr(0.045, 0.075),
      rr(1.8, 3),
      rr(0.6, 1.1),
      0.12,
      { grav: 2.5, drag: 0.4, wob: 1 },
    )
  }
  if (rnd() < dt * 5) {
    const tau = rr(0.5, 1.2),
      o = f.ext + f.v0 * tau,
      sd = rr(-0.7, 0.7) * f.w
    fxSmoke(
      f.x + f.ox * o + ax * sd,
      f.y - 4.5 * tau * tau,
      f.z + f.oz * o + az * sd,
      f.ox * rr(0.1, 0.4),
      rr(0.5, 1.3),
      f.oz * rr(0.1, 0.4),
      rr(1.6, 2.8),
      rr(0.4, 0.7),
      1.1,
      0.16,
      0.12,
      0.11,
      0.3,
      { drag: 0.5, rise: 0.2 },
    )
  }
}
function waterSpray(f: NonNullable<Board['fallAt']>, dt: number) {
  const ax = Math.abs(f.oz),
    az = Math.abs(f.ox)
  if (rnd() < dt * 16) {
    const tau = rr(0.7, 1.25),
      o = f.ext + f.v0 * tau,
      d = 4.5 * tau * tau,
      sd = rr(-0.8, 0.8) * f.w
    fxSmoke(
      f.x + f.ox * o + ax * sd,
      f.y - d,
      f.z + f.oz * o + az * sd,
      f.ox * rr(0.1, 0.5),
      rr(-1.6, -0.6),
      f.oz * rr(0.1, 0.5),
      rr(0.9, 1.7),
      rr(0.3, 0.5),
      0.8,
      0.9,
      1.15,
      1.5,
      0.14,
      { drag: 0.5 },
    )
  }
  if (rnd() < dt * 16) {
    const tau = rr(0.05, 0.5),
      o = f.ext + f.v0 * tau,
      sd = rr(-0.9, 0.9) * f.w
    fxPart(
      f.x + f.ox * o + ax * sd,
      f.y - 4.5 * tau * tau,
      f.z + f.oz * o + az * sd,
      f.ox * rr(0.8, 1.6) + rr(-0.3, 0.3),
      rr(-1, 0.6) - 9 * tau,
      f.oz * rr(0.8, 1.6) + rr(-0.3, 0.3),
      rr(0.5, 0.9),
      rr(0.04, 0.065),
      0.3,
      0.42,
      0.62,
      { grav: 9, drag: 0.2 },
    )
  }
}
function step(rdt: number) {
  G.slowmo = Math.max(0, G.slowmo - rdt)
  const dt = rdt * (G.slowmo > 0 ? lerp(1, 0.32, sat(G.slowmo / 0.35)) : 1)
  G.t += dt
  SH.uTime.value = G.t
  const B = G.B
  beginParts()
  G.hbars.length = 0
  updateFX(dt, G.t)
  const live = G.phase === 'play' || G.phase === 'defeat' || G.phase === 'clear'
  if (live) {
    updateWaves(dt)
    aiThink(dt)
    const hold = screenUp(SCREEN)
    if (!hold) for (const t of G.towers) if (t.alive) t.update(dt)
    if (!hold) updateUnits(dt)
    for (let i = G.mons.length - 1; i >= 0; i--) if (G.mons[i]!.dead) swapRemove(G.mons, i)
    if (!hold) updateProjectiles(dt)
    for (const m of G.mons) drawMonster(m, G.t)
    for (const f of G.men) if (!f.dead) drawFootman(f)
    if (G.phase === 'play') {
      const k0 = (G.gold >= buildCost('archer') ? 1 : 0.5) * (UI.state.manual ? 1.25 : 1)
      for (let i = 0; i < B.pads.length; i++) {
        const p = B.pads[i]
        if (p!.tower) continue
        _mm.compose(
          _mv.set(p!.x, p!.y, p!.z),
          _mq.setFromAxisAngle(_upv, p!.face + Math.sin(G.t * 1.3 + i * 2.1) * 0.3),
          _ms,
        )
        marker.put(_mm, 0, null)
        const w = 0.5 + 0.5 * Math.sin(G.t * 2.1 + i * 1.7),
          sz = 3.7 + 0.25 * w,
          a = (0.55 + 0.45 * w) * k0
        FX.add.push(p!.x, p!.y + 0.07, p!.z, sz, sz, 0, 0, 2.6, 1.6, 0.55, a, 4, 0, 0.52, 1)
      }
    }
  }
  const spray = B.bio.spray
  if (live && B.fallAt && spray === 'lava') lavaSpray(B.fallAt, dt)
  if (live && B.fallAt && spray === 'water') waterSpray(B.fallAt, dt)
  updateDebris(dt, FX.groundAt, (d) => {
    UI.coinFrom(d.p.x, d.p.y, d.p.z, d.value || 0)
    fxTimed(5, d.p.x, d.p.y, d.p.z, 0.5, 0.5, 2.4, 1.8, 0.6, 0.8, 0.12)
  })
  updatePhase(dt)
  updateCamera(dt)
  updateLights(dt, G.t, CAM.x, CAM.z)
  _torch.length = 0
  for (const m of G.mons) if ((m.torch || m.glowL) && !m.dead && m.vis) _torch.push(m)
  for (const f of G.men) if (f.torch && !f.dead) _torch.push(f)
  for (const a of G.arrows) _torch.push(a)
  updateTorchLights(dt, _torch, CAM.x, CAM.z)
  collectMistLights()
  endParts()
  endFX()
  UI.update(rdt)
  if (AU.state.ready) {
    let lit = 0
    for (const t of G.towers) if (t.alive && t.em.on > 0.5 && t.kind !== 'spire') lit++
    AU.setAmbience(
      sat((0.3 + lit * 0.06) * LT.beaconOn + 0.05),
      sat((G.phase === 'play' ? 0.5 : 0.85) * B.bio.wind),
      G.bossAlive && G.phase === 'play' ? 1 : 0,
    )
    AU.update(rdt)
  }
}

let _screenDone = false,
  _screenWas = false,
  _readyT = 0,
  _last = 0,
  _acc = 0,
  _frames = 0,
  _slow = 0,
  _fast = 0,
  _hold = 0,
  _back = 12
function frame(now: number) {
  requestAnimationFrame(frame)
  if (now - _last < 10.5) return
  const raw = (now - _last) / 1000,
    rdt = Math.min(0.05, Math.max(0.001, raw))
  _last = now
  R.frameDt = rdt
  const up = screenUp(SCREEN)
  if (up && !_screenWas) UI.state.keys.clear()
  _screenWas = up
  if (!G.paused && !document.hidden) tickScreen(SCREEN, rdt, !UI.playerActive())
  if (SCREEN.done !== _screenDone) {
    _screenDone = SCREEN.done
    if (_screenDone) AU.sting()
  }
  _readyT = AU.state.ready ? _readyT + rdt : 0
  AU.screenMusic(
    SCREEN_CFG.on && screenUp(SCREEN) && _readyT > 0.3 ? (SCREEN.kind as MusicKind) : null,
  )
  AU.screenUpdate()
  if (SCREEN.kind === 'start') takeStart()
  if (G.paused) {
    updateCamera(rdt)
    UI.update(rdt)
  } else for (let i = 0; i < G.speed; i++) step(rdt)
  R.fade = Math.min(1, R.fade + rdt * 1.6)
  applyCamera()
  renderFrame()
  UI.draw()
  if (document.hidden || raw > 0.25) {
    _acc = 0
    _frames = 0
    return
  }
  _acc += raw
  _frames++
  if (_acc >= 2) {
    const ms = (_acc / _frames) * 1000
    R.fpsText =
      (1000 / ms).toFixed(0) +
      ' fps  ' +
      R.iw +
      'x' +
      R.ih +
      '  calls ' +
      R.renderer.info.render.calls +
      '  mons ' +
      G.mons.length
    if (ms > 22.5) {
      _slow++
      _fast = 0
    } else {
      _slow = 0
      _fast = ms < 18.6 ? _fast + 1 : 0
    }
    _hold -= _acc
    if (!HASH.noscale) {
      if (_slow >= 3 && R.quality <= 0.55 && !R.lite) {
        R.lite = 1
        _slow = 0
        LT.moon.shadow.mapSize.set(1024, 1024)
        if (LT.moon.shadow.map) {
          LT.moon.shadow.map.dispose()
          LT.moon.shadow.map = null
        }
      }
      if (_slow >= 2 && R.quality > 0.55) {
        R.quality = Math.max(0.55, R.quality - 0.15)
        resizeRenderer()
        _slow = 0
        _hold = _back
        _back = Math.min(480, _back * 2)
      } else if (_fast >= 3 && R.quality < 1 && _hold <= 0) {
        R.quality = Math.min(1, R.quality + 0.15)
        resizeRenderer()
        _fast = 0
      }
    }
    _acc = 0
    _frames = 0
  }
}

// Measured ms per step, so the bar moves with the real cost.
const BOARD_WEIGHTS = [20, 31, 15, 12, 1, 18, 1, 11, 10, 12, 2, 1, 5, 6, 26, 24]
let _B: Board
let _gen: ReturnType<typeof buildBoardSteps>
const STEPS: [string, number, () => void][] = [
  ['renderer', 33, bootRenderer],
  ['lighting', 1, bootLighting],
  ['effects', 2, bootEffects],
  ['models', 22, bootModels],
  ['interface', 1, bootInterface],
  ['marker', 1, bootMarker],
  ...BOARD_STEPS.map((nm, i): [string, number, () => void] => [
    nm,
    BOARD_WEIGHTS[i]!,
    () => bootBoard(i),
  ]),
  ['battle', 1, bootBattle],
]
function bootRenderer() {
  if (
    (window as Partial<Window>).matchMedia &&
    matchMedia('(pointer: coarse)').matches &&
    !HASH.noscale
  )
    R.quality = 0.85
  if (
    (window as Partial<Window>).matchMedia &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    FX.shakeK = 0.25
  initRenderer()
  initMaterials()
  resizeRenderer()
}
function bootLighting() {
  initLights()
}
function bootEffects() {
  initFX()
  initWeather()
}
function bootModels() {
  initKits()
}
function bootInterface() {
  UI.init()
  loadBoard()
}
let marker: PartBatch
function bootMarker() {
  marker = new PartBatch(
    (S) => {
      const gold = mulC(COL.gold, 0.85),
        amber = C(0xc9682a)
      S.box(0.08, 1.15, 0.08, 0, 0.57, 0, COL.woodD, { l: L_WOOD, r: [0, 0, 0.05] })
      S.cone(0.07, 0.14, 0.03, 1.2, 0, COL.brass, { n: 4, l: L_METAL, emis: 0.05 })
      for (const [order, nz] of [
        [[0, 1, 2, 0, 2, 3], 1],
        [[0, 3, 2, 0, 2, 1], -1],
      ] as [number[], number][]) {
        const q: Vec3[] = [
            [0.06, 1.1, 0],
            [0.06, 0.68, 0],
            [0.44, 0.78, 0],
            [0.62, 0.89, 0],
          ],
          cols: RGB[] = [gold, amber, amber, gold]
        for (const k of order)
          S.v(
            q[k]![0],
            q[k]![1],
            q[k]![2],
            0,
            0,
            nz,
            cols[k]![0],
            cols[k]![1],
            cols[k]![2],
            q[k]![0] * 0.5,
            q[k]![1] * 0.5,
            L_CLOTH,
            0.9,
            0,
            0.05,
          )
      }
      S.rock(0.12, -0.2, 0.04, 0.15, C(0x767b88), {})
      S.rock(0.09, 0.22, 0.03, -0.12, C(0x4c505c), {})
    },
    14,
    { rad: 0.1 },
  )
}
function bootBoard(i: number) {
  if (i === 0) bootSeed()
  const r = _gen.next()
  if (r.done) _B = G.B = r.value
}
function bootSeed() {
  G.boardSeed = HASH.seed ? +HASH.seed : 1 + Math.floor(Math.random() * 9000)
  G.boardIndex = +(HASH.board || 0)
  G.level = +(HASH.level || 0)
  {
    const bi =
      HASH.biome === undefined
        ? -1
        : BIOMES.findIndex(
            (b) =>
              b.key === HASH.biome || b.name.toLowerCase() === String(HASH.biome).toLowerCase(),
          )
    BIOME.start =
      (bi >= 0
        ? bi
        : HASH.biome !== undefined && isFinite(+HASH.biome)
          ? +HASH.biome
          : HASH.seed
            ? 0
            : Math.floor(Math.random() * BIOMES.length)) - G.boardIndex
  }
  _gen = buildBoardSteps(G.boardSeed++, G.boardIndex++)
}
function bootBattle() {
  R.scene.add(_B.group)
  activateBoard(_B, true)
  beginBattle(true)
  window.addEventListener('resize', resizeRenderer)
  window.addEventListener('orientationchange', () => setTimeout(resizeRenderer, 120))
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeRenderer)
  R.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
  R.canvas.addEventListener('webglcontextrestored', () => location.reload())
  document.addEventListener('visibilitychange', () => {
    AU.setPaused(document.hidden)
    UI.dropTouches()
    if (!document.hidden) {
      _last = performance.now()
      UI.keepAwake()
    }
  })
  window.addEventListener('blur', () => UI.dropTouches())
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange'])
    document.addEventListener(ev, () => setTimeout(resizeRenderer, 60))
  window.__cw = {
    WPL,
    TOWER,
    TOWER_KINDS,
    TOWER_PATHS,
    upgradeCost,
    buildTower,
    upgradeTower,
    sellTower,
    G,
    R,
    CAM,
    UI: Object.assign(UI.state, {
      proj: UI.proj,
      setManual: UI.setManual,
      banner: UI.banner,
      closeMenu: UI.closeMenu,
      lbState,
    }),
    screen: SCREEN,
    totals: TOTALS,
    score: SCORE,
    get audio() {
      return AU.screenState()
    },
    LT,
    FX,
    AI,
    PX,
    REC: PX.REC,
    MON,
    step,
    setPhase,
    savedRun,
    continueSaved,
    spawnMonster,
    hitMonster,
    MAT,
    tick(dt: number, render?: boolean) {
      R.frameDt = dt
      step(dt)
      R.fade = 1
      applyCamera()
      if (render) renderFrame()
      UI.draw()
    },
    bench(n = 40) {
      const gl = R.renderer.getContext(),
        px = new Uint8Array(4)
      applyCamera()
      renderFrame()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      const t0 = performance.now()
      for (let i = 0; i < n; i++) {
        applyCamera()
        renderFrame()
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      }
      return +((performance.now() - t0) / n).toFixed(2)
    },
    build(i: number, kind: string, lvl: number, pi?: number) {
      const pad = G.B.pads[i]
      if (pad!.tower) return
      G.gold += 999
      const t = buildTower(pad!, kind, false)
      for (let k = 0; k < 90; k++) step(1 / 30)
      for (let l = 0; l < (lvl || 0); l++) {
        const up = l === 2 ? pi || 0 : undefined
        G.gold += 999 + upgradeCost(t!, up)!
        upgradeTower(t, false, up)
        for (let k = 0; k < 90; k++) step(1 / 30)
      }
      return t!.kind + t!.lvl
    },
  }
  if (HASH.k) G.k = +HASH.k
  // The mode is set before a fast-forward, which takes rewards. The screens come after it, so none stops it.
  const screens = screensOn(HASH.screens, !!HASH.manual, !!HASH.ff)
  G.rewardMode = rewardMode(HASH.rewards, screens)
  if (HASH.ff) {
    const n = Math.round(+HASH.ff * 30)
    for (let i = 0; i < n; i++) step(1 / 30)
    CAM.sx = CAM.fx
    CAM.sz = CAM.fz
    R.fade = 1
  }
  if (HASH.phase) setPhase(HASH.phase as Phase)
  if (HASH.cam) {
    const c = HASH.cam.split(',').map(Number)
    window.__cw.lock = c
  }
  SCREEN_CFG.on = screens
  if (SCREEN_CFG.on) {
    showScreen(SCREEN, 'start')
    offerContinue(savedRun(), continueSaved)
  }
}
const finishBoot = () => {
  const ld = document.getElementById('load')
  if (ld) ld.remove()
  if (HASH.manual) return
  _last = performance.now()
  requestAnimationFrame(frame)
}
function loadFailed(e: unknown) {
  console.error(e)
  try {
    createLoader([]).fail('Cinderwatch could not start. It needs a browser with WebGL 2 turned on.')
  } catch {}
}
function start() {
  try {
    for (const st of STEPS) st[2]()
    finishBoot()
  } catch (e) {
    loadFailed(e)
  }
}
async function startLoading() {
  try {
    const L = createLoader(STEPS.map((st) => ({ name: st[0], weight: st[1] })))
    for (let i = 0; i < STEPS.length; i++) {
      L.begin(i)
      await paintGap()
      STEPS[i]![2]()
    }
    L.done()
    await paintGap()
    finishBoot()
  } catch (e) {
    loadFailed(e)
  }
}
if (HASH.manual || HASH.ff) start()
else void startLoading()
