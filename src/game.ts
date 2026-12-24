import { HASH, damp, dist2, easeOut, lerp, rnd, rr, sat } from './util'
import { beatenText, beatsChallenge, parseChallenge } from './challenge'
import { BEST_KEY, SCORE, bestRun, resetScore, waveCleared, waveStarted } from './command-score'
import { R } from './post'
import { BIOME, setBiomeLook, updateBiomeLook } from './biome'
import { PATH_STEP } from './layout'
import { buildBoard, disposeBoard, setBoardCasting } from './terrain'
import { FX, LT, addFlame, clearFX, fxDust, fxEmbers, fxSmoke, lightFlash, removeFlame } from './fx'
import { KIT, SPEC, clearDebris, rigHuman, shatter } from './rig'
import { G, TOWER, TOWER_KINDS, TOWER_PATHS, Tower, baseUpgradeCost, upgradeCost } from './towers'
import { buildCost, ringRange, runEffects } from './economy'
import { addReward, autoPick, newRewards, offerRewards } from './rewards'
import { MON, removeMonster, rigMonster, spawnMonster } from './monsters'
import {
  ROSTER,
  WPL,
  bossType,
  endWave,
  progressLabel,
  queueNextWave,
  takeWave,
  waveLabel,
  waveMenu,
} from './waves'
import * as UI from './ui'
import { resetJam, towerGone } from './jam'
import { beginOver, cancelOver, consumePlayAgain, defeatHeld, overTick } from './leaderboard-hud'
import {
  SCREEN,
  SCREEN_CFG,
  TOTALS,
  addGold,
  addTime,
  pressStart,
  resetTotals,
  screenUp,
  setLivesLost,
  offerCards,
  showScreen,
  takeDone,
} from './screens'
import { clearSave, continueRun, readSave, saveRun, savingOn } from './save'
import { sfx } from './sfx'
import type { AiOpt, Phase, Board, Pad } from './types'

export { WPL, progressLabel }

export const CHALLENGE = parseChallenge(HASH.vs)
let beatenShown = false
let beatenPending = false

function saveBest() {
  const best = bestRun(G.best, SCORE)
  if (best > G.best) {
    G.best = best
    try {
      localStorage.setItem(BEST_KEY, '' + best)
    } catch {}
  }
}

function saveStore() {
  if (!savingOn(SCREEN_CFG.on, HASH)) return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}
// Called before beginBattle changes G.press, with the board standing that startRise built.
function saveBattlefield() {
  const store = saveStore()
  if (!store || G.level < 1 || !UI.playerActive()) return
  saveRun(store, {
    level: G.level,
    boardSeed: G.boardSeed! - 1,
    boardIndex: G.boardIndex! - 1,
    biomeStart: BIOME.start,
    press: G.press,
    run: G.run,
    cleared: SCORE.cleared,
    rewards: G.rewards,
  })
}
function dropSave() {
  const store = saveStore()
  if (store) clearSave(store)
}
export function savedRun() {
  const store = saveStore()
  return store && readSave(store)
}

let continued = false
// The wave plate names the board standing, so the saved level waits for the saved board to rise.
let savedLevel: number | null = null
let savedRewards = newRewards()

function resetRewards(rewards = newRewards()) {
  G.rewards = rewards
  G.offer = []
  G.pick = null
}
// The cleared battlefield's board still stands, so its seed is the one before the next.
function aiReward() {
  return autoPick(G.rewardMode, G.offer, G.rewards, G.boardSeed! - 1, G.level)
}
function takeReward() {
  const key = G.pick ?? aiReward()
  resetRewards(key ? addReward(G.rewards, key) : G.rewards)
}
/** Leaves the start screen for the saved battlefield. */
export function continueSaved() {
  const store = saveStore()
  if (!store || SCREEN.kind !== 'start' || !screenUp(SCREEN)) return false
  const save = continueRun(store)
  if (!save) return false
  savedLevel = save.level
  savedRewards = save.rewards ?? newRewards()
  G.boardSeed = save.boardSeed
  G.boardIndex = save.boardIndex
  BIOME.start = save.biomeStart
  G.press = save.press
  G.run = save.run
  G.restart = false
  G.advance = false
  resetScore(SCORE)
  SCORE.cleared = save.cleared
  UI.setManual(true)
  UI.state.msg = null
  UI.state.titleT = 16
  continued = true
  pressStart(SCREEN)
  setPhase('crumble')
  return true
}
/** Closes a finished start screen. START begins a new run, which deletes the save. */
export function takeStart() {
  if (takeDone(SCREEN) === 'start' && !continued) {
    dropSave()
  }
}

function startWave() {
  G.k = (G.k % WPL) + 1
  G.queue = takeWave()
  waveStarted(SCORE, G.k === 1, UI.playerActive())
  saveBest()
  G.waveT = 0
  G.spawning = true
  G.bossWave = G.k === WPL
  G.waveKills = 0
  G.waveLeaks = 0
  G.trickle = 6
  G.trickleN = 0
  sfx(G.bossWave ? 'hornBoss' : 'horn', G.B.cave.x, G.B.cave.z, 1.1)
  UI.banner(
    G.bossWave ? waveLabel() + ' · ' + MON[bossType()]!.name : waveLabel(),
    G.bossWave ? 3.6 : 2.2,
    G.bossWave,
  )
  beatenPending = !beatenShown && beatsChallenge(CHALLENGE, SCORE.cleared, UI.playerActive())
}
export function updateWaves(dt: number) {
  if (beatenPending) {
    if (G.phase !== 'play' || !UI.playerActive()) beatenPending = false
    else if (!UI.state.msg) {
      beatenPending = false
      beatenShown = true
      UI.banner(beatenText(CHALLENGE!), 4, false)
    }
  }
  if (G.phase !== 'play' || screenUp(SCREEN)) return
  addTime(TOTALS, dt)
  if (G.lives <= 0) {
    setPhase('defeat')
    return
  }
  if (G.spawning) {
    G.waveT += dt
    // A killed boss falls for 1.9 s before it counts as dead; the cave stops at the killing blow.
    const bossBeaten = G.bossWave && G.mons.some((m) => m.def.boss && m.dying > 0)
    if (bossBeaten) G.queue.length = 0
    while (G.queue.length && G.queue[0]!.t <= G.waveT) {
      if (G.mons.length > 84) break
      const e = G.queue.shift()
      spawnMonster(e!.type, { hpMul: e!.hpMul })
    }
    if (!G.queue.length) {
      const bossUp = G.mons.some((m) => m.def.boss && !m.dead)
      G.bossAlive = bossUp && !bossBeaten
      if (G.bossWave && bossUp) {
        G.trickle -= dt
        if (!bossBeaten && G.trickle <= 0 && G.trickleN! < 9) {
          G.trickleN!++
          G.trickle = rr(3.2, 4.6)
          const tm = waveMenu(WPL, G.level).filter((e) => ROSTER[e[0]]![0]! < 13),
            ty = tm[Math.floor(rnd() * tm.length)]![0],
            n = Math.max(1, Math.min(5, Math.round(8 / ROSTER[ty]![0]!))),
            hpMul = (1 + 0.5) * (1 + 0.22 * G.level)
          for (let i = 0; i < n; i++) G.queue.push({ t: G.waveT + i * 0.4, type: ty, hpMul })
        }
      } else {
        G.spawning = false
        endWave()
        if (!G.bossWave) queueNextWave()
        G.nextIn = G.bossWave ? -1 : 6.5
        G.clearT = 0
      }
    }
  } else if (G.bossWave) {
    G.clearT += dt
    if (!G.mons.some((m) => !m.dead) || G.clearT > 40) {
      setPhase('clear')
    }
  } else {
    G.nextIn -= dt
    if (G.nextIn <= 0) startWave()
  }
}
export function callWaveEarly() {
  if (G.phase === 'play' && !G.spawning && !G.bossWave && G.nextIn > 0.4) {
    const bonus = Math.round(G.nextIn * 3)
    G.gold += bonus
    addGold(TOTALS, bonus)
    G.nextIn = 0.05
    return true
  }
  return false
}

function padCoverage(pad: Pad, range: number) {
  const B = G.B
  let c = 0
  const r2 = range * range
  for (let i = 0; i < B.n; i += 2)
    if (dist2(pad.x, pad.z, B.px[i]!, B.pz[i]!) < r2) c += PATH_STEP * 2
  return c
}
export function buildTower(pad: Pad, kind: string, byPlayer: boolean) {
  const cost = buildCost(kind)
  if (pad.tower || G.gold < cost || G.phase !== 'play') return null
  G.gold -= cost
  UI.state.goldShown = Math.min(UI.state.goldShown, G.gold)
  const t = new Tower(pad, kind, G.B.pads.indexOf(pad))
  G.towers.push(t)
  UI.ping(pad.x, pad.y, pad.z, byPlayer)
  return t
}
export function upgradeTower(
  t: Tower | null | undefined,
  byPlayer: boolean,
  pi: number | undefined,
) {
  if (!t || t.lvl >= 3 || t.state !== 'active' || G.phase !== 'play') return false
  if (t.lvl === 2 && pi === undefined) return false
  const c = upgradeCost(t, pi)
  if (G.gold < c!) return false
  G.gold -= c!
  UI.state.goldShown = Math.min(UI.state.goldShown, G.gold)
  t.upgrade(pi)
  UI.ping(t.x, t.y, t.z, byPlayer)
  return true
}
function aiPath(t: Tower, air: number, armor: number, swarm: number) {
  const mine = G.towers.filter((o) => o.alive && o.kind === t.kind && o.path),
    P = TOWER_PATHS[t.kind],
    took = (k: string) => mine.filter((o) => o.path === k).length
  let a = 1,
    b = 1
  if (t.kind === 'archer') {
    a += armor * 0.06
    b += swarm * 0.05 + air * 0.04
  } else if (t.kind === 'bombard') {
    a += t.pad.s / G.B.L < 0.5 ? 0.15 : 0
    b += swarm * 0.05
  } else if (t.kind === 'spire') {
    a += swarm * 0.05
    b += armor * 0.05 + air * 0.03
  } else {
    a += armor * 0.05 + (t.pad.s / G.B.L > 0.6 ? 0.15 : 0)
    b += swarm * 0.06
  }
  a -= took(P![0]!.key) * 0.4
  b -= took(P![1]!.key) * 0.4
  return a + (((t.idx * 7 + G.level * 3) % 5) - 2) * 0.12 >= b ? 0 : 1
}
export function sellTower(t: Tower | null | undefined) {
  if (!t || !t.alive || G.phase !== 'play') return false
  const refund = Math.round(t.spent * 0.6)
  G.gold += refund
  towerGone(G.jam, t)
  t.sell()
  const i = G.towers.indexOf(t)
  if (i >= 0) G.towers.splice(i, 1)
  return true
}

export const AI = { think: 0.15, wait: 0, last: '' }
export function aiThink(dt: number) {
  if (G.phase !== 'play' || UI.playerActive() || screenUp(SCREEN)) return
  AI.think -= dt
  if (AI.think > 0) return
  AI.think = 0.5
  const B = G.B,
    towers = G.towers.filter((t) => t.alive),
    empty = B.pads.filter((p) => !p.tower),
    N = towers.length
  const cnt: Record<string, number> = { archer: 0, bombard: 0, spire: 0, guard: 0 }
  for (const t of towers) cnt[t.kind]!++
  const ideal: Record<string, number> = { archer: 0.36, bombard: 0.22, spire: 0.2, guard: 0.22 }
  const lt = G.leakTypes
  let air = 0,
    armor = 0,
    swarm = 0
  for (const ty in lt) {
    const c = MON[ty]!.cat
    if (c === 'air') air += lt[ty]!
    else if (c === 'armor') armor += lt[ty]!
    else if (c === 'swarm') swarm += lt[ty]!
  }
  const gatePress = sat(G.leaks / 8)
  const opts: AiOpt[] = []
  for (const kind of TOWER_KINDS) {
    const def = TOWER[kind]
    let need = ideal[kind]! * (N + 1.6) - cnt[kind]! + 0.35
    if (kind === 'archer') need += air * 0.2 + (N === 0 ? 1 : 0)
    if (kind === 'spire') need += air * 0.12 + armor * 0.1
    if (kind === 'bombard')
      need += armor * 0.08 + swarm * 0.06 + (N >= 2 && cnt.bombard === 0 ? 0.5 : 0)
    if (kind === 'guard') need += swarm * 0.04 + (N >= 1 && cnt.guard === 0 ? 0.9 : 0)
    if (need <= 0) continue
    for (const pad of empty) {
      const range = ringRange(kind, def!, 0),
        cov = padCoverage(pad, range) / (range * 2)
      let sc = need * (0.55 + cov * 0.5)
      const rel = pad.s / B.L
      if (N < 2) sc *= 1 - Math.abs(rel - 0.42) * 0.9
      sc *= 1 + gatePress * (rel - 0.5) * 0.8
      let syn = 0
      for (const t of towers) {
        const d = Math.hypot(t.x - pad.x, t.z - pad.z)
        if (kind === 'guard' && t.kind !== 'guard' && d < t.range! + 1.5) syn += 0.16
        if (kind !== 'guard' && t.kind === 'guard' && d < range + 1) syn += 0.2
        if (t.kind === kind && d < 6) syn -= 0.12
      }
      if (kind === 'guard') {
        sc *= 0.8 + 0.5 * rel
        for (const t of towers) if (t.kind === 'guard' && Math.abs(t.pad.s - pad.s) < 9) syn -= 0.5
      }
      sc *= 1 + syn
      opts.push({ sc, cost: buildCost(kind), act: 'build', kind, pad })
    }
  }
  for (const t of towers) {
    if (t.state !== 'active' || t.lvl >= 3) continue
    const pi = t.lvl === 2 ? aiPath(t, air, armor, swarm) : undefined,
      c = upgradeCost(t, pi),
      use = sat(t.recent / 60)
    let sc =
      (0.5 + use * 0.9 + (t.lvl === 0 ? 0.12 : 0)) *
      (N >= 4 ? 1.25 : 0.7) *
      (empty.length === 0 ? 1.6 : 1) *
      (110 / baseUpgradeCost(t, pi)!)
    if (t.lvl === 2 && towers.some((o) => o.lvl < 2 && o.state === 'active')) sc *= 0.75
    if (t.kind === 'archer') sc *= 1 + air * 0.06
    if (t.kind === 'spire') sc *= 1 + armor * 0.05
    opts.push({ sc, cost: c!, act: 'up', t, pi })
  }
  if (!opts.length) return
  opts.sort((a, b) => b.sc - a.sc)
  let pick = opts[0]
  if (pick!.cost > G.gold) {
    AI.wait += 0.5
    const aff = opts.find((o) => o.cost <= G.gold && o.sc > pick!.sc * (AI.wait > 9 ? 0.45 : 0.8))
    if (!aff) return
    pick = aff
  }
  AI.wait = 0
  if (pick!.act === 'build') buildTower(pick!.pad!, pick!.kind!, false)
  else upgradeTower(pick!.t, false, pick!.pi)
  AI.think = N < 3 ? 0.12 : 0.8
}

export function setPhase(p: Phase) {
  G.phase = p
  if (p !== 'play') G.next = null
  if (p !== 'defeat') cancelOver()
  G.phaseT = 0
  if (p === 'clear') {
    waveCleared(SCORE, UI.playerActive())
    saveBest()
    G.advance = true
    if (G.rewardMode !== 'none') {
      G.offer = offerRewards(G.boardSeed! - 1, G.level)
      G.pick = null
    }
    UI.banner('The pass holds', 3.2, false)
    UI.closeMenu()
  }
  if (p === 'defeat') {
    G.advance = false
    resetJam(G.jam)
    dropSave()
    UI.banner('The beacon is out', 4.2, true)
    if (UI.playerActive())
      beginOver(SCORE.cleared, G.B.bio.name.toUpperCase() + ' · BATTLEFIELD ' + (G.level + 1))
    UI.closeMenu()
    sfx('beaconOut', G.B.beacon.x, G.B.beacon.z, 1.2)
    fxEmbers(G.B.beacon.x, G.B.beacon.y, G.B.beacon.z, 60, 0.8)
    for (let i = 0; i < 14; i++)
      fxSmoke(
        G.B.beacon.x + rr(-0.4, 0.4),
        G.B.beacon.y + rr(0, 1),
        G.B.beacon.z + rr(-0.4, 0.4),
        rr(-0.3, 0.3),
        rr(0.8, 2),
        rr(-0.3, 0.3),
        rr(2, 4),
        1,
        2,
        0.2,
        0.2,
        0.22,
        0.6,
        { drag: 0.5, rise: 0.2 },
      )
  }
  if (p === 'crumble') startCrumble()
  if (p === 'rise') startRise()
}
function startCrumble() {
  const B = G.B
  for (const m of G.mons)
    if (!m.dead) {
      shatter((e) => rigMonster(e), m, [0, 1, 0], { spread: 1.2, life: 1 })
      removeMonster(m)
    }
  for (const f of G.men)
    if (!f.dead) {
      f.weapon = KIT.item.blade!
      shatter((e) => rigHuman(KIT.foot, SPEC.foot!, e), f, [0, 1, 0], { spread: 1, life: 1 })
      f.dead = f.gone = true
      f.alive = false
      if (f.flame) removeFlame(f.flame)
    }
  G.mons.length = 0
  resetJam(G.jam)
  G.men.length = 0
  G.arrows.length = 0
  G.shells.length = 0
  G.stuck.length = 0
  G.fields.length = 0
  for (const t of G.towers) {
    t.em.alive = false
    LT.emitters[t.idx] = null
    removeFlame(t.flame)
    removeFlame(t.flame2)
    t.flame = t.flame2 = null
    t.archers.length = 0
    t.alive = false
    t.state = 'gone'
    let best = null,
      bd = 1e9
    for (const p of B.pieces)
      if (p.kind === 'chunk') {
        const d = dist2(p.cx, p.cz, t.x, t.z)
        if (d < bd) {
          bd = d
          best = p
        }
      }
    if (best) best.mesh.attach(t.group)
  }
  for (const f of B.flames!) removeFlame(f)
  B.flames!.length = 0
  for (const p of B.pieces) {
    p.t = 0
    p.delay =
      0.25 + rnd() * 0.9 + sat((36 - (p.cx + p.cz)) / 72) * 1.3 + (p.kind !== 'chunk' ? 0.2 : 0)
    p.vy = 0
  }
  FX.groundAt = () => -500
  clearFX()
  setBoardCasting(B, true)
  sfx('crumble', 0, 0, 1.3)
  FX.shake = 1.2
}
function startRise() {
  if (G.B) {
    for (const t of G.towers) {
      t.clearModel(false)
    }
    G.towers.length = 0
    resetJam(G.jam)
    clearDebris()
    disposeBoard(G.B)
  }
  for (let i = 0; i < LT.emitters.length; i++) LT.emitters[i] = null
  const B = (G.B = buildBoard(G.boardSeed!++, G.boardIndex!++))
  R.scene.add(B.group)
  activateBoard(B, false)
  setBoardCasting(B, true)
  for (const p of B.pieces) {
    p.t = 0
    p.delay =
      sat((p.cx + p.cz + 36) / 72) * 1.7 +
      rnd() * 0.25 +
      (p.kind === 'chunk' ? 0 : 2.0 + rnd() * 0.3)
    p.mesh.visible = false
  }
  sfx('rise', 0, 0, 1.2)
  UI.banner(B.bio.name, 3.6, false)
}
export function activateBoard(B: Board, lit: boolean) {
  B.flames = []
  const b = B.beacon
  B.beaconFlame = addFlame({
    x: b.x,
    y: b.y - 0.12,
    z: b.z,
    size: 2.3,
    layers: 3,
    embers: 2.6,
    glow: 1.1,
    smoke: 5,
    on: lit ? 1 : 0,
  })
  B.flames.push(B.beaconFlame)
  for (const f of B.fires)
    B.flames.push(
      addFlame(
        Object.assign(
          { x: f.x, y: f.y, z: f.z, size: f.size, embers: 0.5, glow: 0.8, on: lit ? 1 : 0 },
          f.fx,
        ),
      ),
    )
  LT.beaconPos = b
  LT.beaconOn = lit ? 1 : 0
  LT.beaconLevel = 1
  LT.envSrc = B.env.slice(0, LT.env.length)
  LT.envK = lit ? 1 : 0
  setBiomeLook(B, lit)
  FX.groundAt = B.heightAt
  G.padCov = null
}
export function beginBattle(first: boolean) {
  const B = G.B,
    fx = runEffects()
  G.maxLives = 20 + fx.startLives
  G.lives = G.maxLives
  G.gold = 300 + 80 * Math.min(G.level, 10) + 30 * Math.max(0, G.level - 10) + fx.startGold
  G.bountyMul = (1 + 0.15 * Math.min(G.level, 9) + 0.06 * Math.max(0, G.level - 9)) * fx.bounty
  G.dmgMul = 1.55 + 0.2 * G.level
  saveBattlefield()
  G.press = lerp(G.press, 1, 0.5)
  UI.state.goldShown = G.gold
  G.k = 0
  resetTotals(TOTALS)
  G.leaks = 0
  G.leakTypes = {}
  G.spawning = false
  G.bossWave = false
  G.bossAlive = false
  G.nextIn = first ? 0.9 : 1.6
  G.queue = []
  G.next = null
  AI.think = 0.15
  AI.wait = 0
  const n = 4 + Math.min(3, G.level)
  for (let i = 0; i < n; i++)
    spawnMonster(i === n - 1 && G.level > 0 ? 'knight' : 'skel', {
      s: B.cave.s + 2.2 + i * 1.15,
      lat: rr(-0.7, 0.7),
      hpMul: 1 + 0.22 * G.level,
    })
  G.phase = 'play'
  G.phaseT = 0
}
export function updatePhase(dt: number) {
  G.phaseT += dt
  const B = G.B,
    t = G.phaseT
  updateBiomeLook(dt)
  LT.envK = damp(LT.envK, G.phase === 'crumble' ? 0 : G.phase === 'rise' && t < 2.4 ? 0 : 1, 2, dt)
  LT.beaconMul = damp(LT.beaconMul, B.bio.beacon || 1, 2, dt)
  const want = G.phase === 'defeat' ? 0 : G.phase === 'rise' ? (t > B.igniteAt! ? 1 : 0) : 1
  LT.beaconOn = damp(LT.beaconOn, want, want ? 3 : 1.6, dt)
  LT.beaconLevel = damp(LT.beaconLevel, G.lives / G.maxLives, 3, dt)
  if (B.beaconFlame) {
    const f = B.beaconFlame,
      lv = LT.beaconLevel
    f.on = LT.beaconOn
    f.size = 2.35 * (0.42 + 0.58 * lv) * (1 - 0.32 * LT.beaconGutter)
    f.embers = 1 + 2 * lv + 6 * LT.beaconGutter
  }
  for (let i = 1; i < B.flames!.length; i++) B.flames![i]!.on = LT.beaconOn
  if (G.phase === 'clear') {
    // After the 40 s limit, a monster still on the road can take the last life.
    // Once the cleared screen has shown, the battlefield is won.
    if (G.lives <= 0 && SCREEN.kind !== 'cleared') setPhase('defeat')
    else if (!SCREEN_CFG.on) {
      if (t > 2.6) setPhase('crumble')
    } else if (t > 3.2) {
      if (SCREEN.kind === 'none') {
        setLivesLost(TOTALS, G.maxLives, G.lives)
        showScreen(SCREEN, 'cleared')
        offerCards(SCREEN, G, aiReward, () => UI.setManual(true))
      } else if (SCREEN.kind === 'cleared' && takeDone(SCREEN)) setPhase('crumble')
    }
  } else if (G.phase === 'defeat') {
    for (const tw of G.towers) {
      tw.em.on = damp(tw.em.on, 0, 1.5 + tw.idx * 0.15, dt)
      if (tw.flame) tw.flame.on = tw.em.on
      if (tw.flame2) tw.flame2.on = tw.em.on
    }
    overTick(t)
    if (!defeatHeld() && (t > 4.4 || consumePlayAgain())) {
      G.restart = true
      G.press = Math.max(0.8, G.press * 0.85)
      G.run++
      setPhase('crumble')
    }
  } else if (G.phase === 'crumble') {
    let done = true
    for (const p of B.pieces) {
      const u = t - p.delay
      if (u < 0) {
        p.mesh.position.set(
          p.cx + rr(-0.03, 0.03) * sat(t * 2),
          p.cy,
          p.cz + rr(-0.03, 0.03) * sat(t * 2),
        )
        done = false
        continue
      }
      const y = p.cy - 9 * u * u - u * 1.2
      p.mesh.position.set(p.cx, y, p.cz)
      p.mesh.rotation.set(p.spin.x * u * 0.5, p.spin.y * u * 0.25, p.spin.z * u * 0.5)
      if (!p.dusted) {
        p.dusted = true
        fxDust(p.cx, 0, p.cz, 5, 2.2, { speed: 2.5, life: 1.4 })
        FX.shake = Math.min(1, FX.shake + 0.12)
      }
      if (y > -60) done = false
      else p.mesh.visible = false
    }
    if (done || t > 5.2) {
      if (G.advance) {
        takeReward()
        G.level++
        G.advance = false
      }
      if (G.restart) {
        G.level = 0
        G.restart = false
        resetRewards()
        resetScore(SCORE)
      }
      if (savedLevel !== null) {
        G.level = savedLevel
        resetRewards(savedRewards)
        savedLevel = null
      }
      setPhase('rise')
    }
  } else if (G.phase === 'rise') {
    let done = true
    for (const p of B.pieces) {
      const u = (t - p.delay) / (p.kind === 'chunk' ? 1.15 : 0.8)
      if (u < 0) {
        done = false
        continue
      }
      p.mesh.visible = true
      if (u >= 1) {
        p.mesh.position.set(p.cx, p.cy, p.cz)
        p.mesh.rotation.set(0, 0, 0)
        if (!p.set) {
          p.set = true
          if (p.kind !== 'chunk') {
            fxDust(p.cx, p.cy + 0.2, p.cz, 12, 2.2, { speed: 3 })
            FX.shake = Math.min(1, FX.shake + 0.3)
            sfx('hammer', p.cx, p.cz, 1, 0.1)
          }
        }
        continue
      }
      done = false
      const e = easeOut(u),
        k = 1 - e
      if (p.kind === 'chunk') {
        p.mesh.position.set(p.cx, p.cy - 30 * k, p.cz)
        p.mesh.rotation.set(p.spin.x * k * 0.7, p.spin.y * k * 0.5, p.spin.z * k * 0.7)
      } else {
        const d = 1 - u * u
        p.mesh.position.set(p.cx, p.cy + 16 * d, p.cz)
        p.mesh.rotation.set(0, 0, 0)
      }
    }
    if (done && !B.igniteAt) {
      B.igniteAt = t + 0.25
    }
    if (B.igniteAt && t > B.igniteAt && !B.lit) {
      B.lit = true
      sfx('ignite', B.beacon.x, B.beacon.z, 1.3, 1)
      lightFlash(B.beacon.x, B.beacon.y + 1, B.beacon.z, 0xffa050, 2600, 0.7, 60)
      fxEmbers(B.beacon.x, B.beacon.y, B.beacon.z, 50, 0.6)
      FX.shake = 0.5
    }
    if (B.lit && t > B.igniteAt! + 0.7) {
      setBoardCasting(B, false)
      beginBattle(false)
    }
  }
}
