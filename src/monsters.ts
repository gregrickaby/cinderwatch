import type * as THREE from 'three'
import { PI, TAU, angDamp, clamp, damp, dist2, lerp, rnd, rr, sat, swapRemove } from './util'
import { PATH_STEP, ROAD_HALF } from './layout'
import { pathAt, pathNear } from './terrain'
import {
  FX,
  LT,
  addFlame,
  fxBolt,
  fxDust,
  fxEmbers,
  fxExplosion,
  fxPart,
  fxSmoke,
  fxSparks,
  fxTimed,
  lightFlash,
  removeFlame,
} from './fx'
import { KIT, RIGOUT, SPEC, addDebris, rigBat, rigHuman, rigRat, rigSlime, shatter } from './rig'
import { rigSpider, rigToad, rigWisp, rigWolf, rigWraith } from './bestiary'
import { G, type Tower, _ap, _tm, _tq, _ts, _tv } from './towers'
import { hitMonster } from './combat'
import { runEffects } from './economy'
import * as UI from './ui'
import { CAM } from './cam-state'
import { sfx } from './sfx'
import { TOTALS, addGold, addSlain } from './screens'
import { JAM, monsterGone, pickTarget, tickJam } from './jam'
import type { Footman, MonDef, Monster, PathOut, XYZ } from './types'

export const MON: Record<string, MonDef> = {
  skel: {
    name: 'Skeleton',
    hp: 34,
    spd: 1.35,
    rad: 0.27,
    mass: 1,
    bounty: 6,
    lives: 1,
    hitH: 0.75,
    top: 1.45,
    dmg: 6,
    atkT: 0.95,
    eye: [3.4, 0.9, 0.2],
    scale: 1,
    death: 'bones',
    blade: true,
  },
  rat: {
    name: 'Giant rat',
    tip: 'Fast and frail. Comes in packs.',
    hp: 13,
    spd: 2.65,
    rad: 0.2,
    mass: 0.45,
    bounty: 3,
    lives: 1,
    hitH: 0.2,
    top: 0.5,
    dmg: 3,
    atkT: 0.6,
    eye: [3.2, 0.4, 0.3],
    scale: 1,
    death: 'fur',
    cat: 'swarm',
  },
  slime: {
    name: 'Slime',
    tip: 'Splits in two when it dies.',
    hp: 95,
    spd: 0.82,
    rad: 0.42,
    mass: 2.2,
    bounty: 9,
    lives: 1,
    hitH: 0.3,
    top: 0.75,
    dmg: 8,
    atkT: 1.2,
    eye: [1.8, 2.8, 0.4],
    scale: 1,
    death: 'goo',
    hop: [0.95, 2.35],
    split: ['slimelet', 2],
  },
  slimelet: {
    name: 'Slimelet',
    hp: 30,
    spd: 1.2,
    rad: 0.26,
    mass: 0.9,
    bounty: 3,
    lives: 1,
    hitH: 0.2,
    top: 0.48,
    dmg: 4,
    atkT: 1.0,
    eye: [1.8, 2.8, 0.4],
    scale: 0.58,
    death: 'goo',
    hop: [1.25, 2.35],
    cat: 'swarm',
  },
  knight: {
    name: 'Skeleton knight',
    tip: 'Its armor turns most arrows.',
    hp: 118,
    spd: 1.0,
    rad: 0.3,
    mass: 2.2,
    bounty: 15,
    lives: 1,
    hitH: 0.8,
    top: 1.6,
    dmg: 11,
    atkT: 1.05,
    eye: [0.5, 1.7, 3.4],
    scale: 1.08,
    armor: 0.35,
    death: 'bones',
    blade: true,
    cat: 'armor',
    tint: [0.74, 0.78, 0.9],
  },
  bat: {
    name: 'Bat',
    tip: 'Flies over the road. Only archers and spires reach it.',
    hp: 20,
    spd: 2.3,
    rad: 0.22,
    mass: 0.3,
    bounty: 6,
    lives: 1,
    hitH: 0,
    top: 0.35,
    dmg: 0,
    atkT: 1,
    eye: [3.2, 0.5, 0.3],
    scale: 1.25,
    fly: true,
    death: 'bat',
    cat: 'air',
    alt: [2.9, 3.8],
    flap: 21,
  },
  ghoul: {
    name: 'Ghoul',
    tip: 'Runs faster the more it is hurt.',
    hp: 40,
    spd: 1.85,
    rad: 0.27,
    mass: 0.9,
    bounty: 7,
    lives: 1,
    hitH: 0.5,
    top: 0.95,
    dmg: 9,
    atkT: 0.7,
    eye: [3.2, 2.8, 0.6],
    scale: 0.62,
    frenzy: 0.55,
    death: 'flesh',
    tint: [1.24, 1.03, 1.9],
  },
  spider: {
    name: 'Cave spider',
    tip: 'Slips past your footmen.',
    hp: 20,
    spd: 2.25,
    rad: 0.24,
    mass: 0.4,
    bounty: 3,
    lives: 1,
    hitH: 0.18,
    top: 0.45,
    dmg: 4,
    atkT: 0.6,
    eye: [3.4, 0.3, 0.2],
    scale: 1,
    slip: true,
    death: 'bug',
    cat: 'swarm',
    tint: [0.6, 0.55, 0.6],
  },
  scarab: {
    name: 'Scarab',
    hp: 9,
    spd: 2.5,
    rad: 0.15,
    mass: 0.2,
    bounty: 1,
    lives: 1,
    hitH: 0.1,
    top: 0.28,
    dmg: 2,
    atkT: 0.6,
    eye: [1.2, 3.0, 2.6],
    scale: 0.5,
    slip: true,
    death: 'bug',
    cat: 'swarm',
    tint: [1.5, 1.15, 0.45],
  },
  wolf: {
    name: 'Dire wolf',
    tip: 'Fast, and it bites hard.',
    hp: 38,
    spd: 2.7,
    rad: 0.3,
    mass: 0.9,
    bounty: 7,
    lives: 1,
    hitH: 0.4,
    top: 0.85,
    dmg: 12,
    atkT: 0.7,
    eye: [3.4, 2.6, 0.3],
    scale: 1,
    death: 'fur',
    cat: 'swarm',
    tint: [0.8, 0.8, 0.9],
  },
  bomber: {
    name: 'Sapper',
    tip: 'Its powder keg blows up friend and foe.',
    jamTip: 'Its powder keg can jam a tower.',
    hp: 38,
    spd: 1.55,
    rad: 0.27,
    mass: 1,
    bounty: 8,
    lives: 2,
    hitH: 0.75,
    top: 1.55,
    dmg: 0,
    atkT: 1,
    eye: [3.6, 1.4, 0.2],
    scale: 1,
    explode: { r: 1.7, dmg: 46, men: 30 },
    death: 'bones',
    tint: [0.95, 0.85, 0.75],
  },
  wraith: {
    name: 'Wraith',
    tip: 'Arrows and swords miss while it fades.',
    hp: 58,
    spd: 1.3,
    rad: 0.28,
    mass: 1,
    bounty: 11,
    lives: 1,
    hitH: 0.8,
    top: 1.5,
    dmg: 0,
    atkT: 1,
    eye: [0.8, 2.4, 3.6],
    scale: 1,
    ghost: [1.7, 3.0],
    death: 'ghost',
  },
  toad: {
    name: 'Bog toad',
    tip: 'Covers ground in long hops.',
    hp: 78,
    spd: 1.0,
    rad: 0.38,
    mass: 1.8,
    bounty: 9,
    lives: 1,
    hitH: 0.3,
    top: 0.75,
    dmg: 9,
    atkT: 1.0,
    eye: [3.0, 2.4, 0.3],
    scale: 1,
    hop: [1.2, 2.5],
    death: 'flesh',
  },
  wisp: {
    name: 'Wisp',
    tip: 'A fast flyer. Easy to kill, hard to catch.',
    hp: 10,
    spd: 3.0,
    rad: 0.14,
    mass: 0.1,
    bounty: 2,
    lives: 1,
    hitH: 0,
    top: 0.3,
    dmg: 0,
    atkT: 1,
    eye: [1, 1, 1],
    scale: 1,
    fly: true,
    death: 'wisp',
    cat: 'air',
    alt: [1.3, 2.3],
    flap: 6,
    glow: 8,
  },
  drummer: {
    name: 'War drummer',
    tip: 'Speeds up everything near it.',
    hp: 92,
    spd: 1.15,
    rad: 0.3,
    mass: 1.6,
    bounty: 14,
    lives: 1,
    hitH: 0.8,
    top: 2.35,
    dmg: 6,
    atkT: 1,
    eye: [3.6, 0.6, 0.2],
    scale: 1.05,
    aura: [3.4, 0.3],
    death: 'bones',
  },
  gargoyle: {
    name: 'Gargoyle',
    tip: 'A flyer that shrugs off arrows.',
    jamTip: 'Its screech can jam a tower.',
    hp: 90,
    spd: 1.6,
    rad: 0.32,
    mass: 1.2,
    bounty: 13,
    lives: 1,
    hitH: 0,
    top: 0.6,
    dmg: 0,
    atkT: 1,
    eye: [3.6, 1.2, 0.2],
    scale: 1.15,
    fly: true,
    armor: 0.5,
    death: 'rock',
    cat: 'air',
    alt: [2.4, 3.1],
    flap: 9,
  },
  necro: {
    name: 'Necromancer',
    tip: 'Raises skeletons as it walks.',
    hp: 105,
    spd: 0.85,
    rad: 0.3,
    mass: 1.6,
    bounty: 18,
    lives: 1,
    hitH: 0.8,
    top: 1.8,
    dmg: 5,
    atkT: 1.2,
    eye: [0.6, 3.4, 1.0],
    scale: 1.08,
    summon: { type: 'skel', n: 2, every: 7.5, max: 3, hp: 0.6 },
    death: 'bones',
    tint: [0.7, 0.74, 0.7],
  },
  mummy: {
    name: 'Mummy',
    tip: 'Bursts into scarabs when it falls.',
    hp: 135,
    spd: 0.9,
    rad: 0.3,
    mass: 2,
    bounty: 14,
    lives: 1,
    hitH: 0.8,
    top: 1.55,
    dmg: 12,
    atkT: 1.1,
    eye: [0.6, 3.0, 2.6],
    scale: 1.1,
    split: ['scarab', 3],
    death: 'bones',
    tint: [1.08, 0.95, 0.72],
  },
  brute: {
    name: 'Troll',
    tip: 'Heals unless you keep hitting it.',
    hp: 360,
    spd: 0.82,
    rad: 0.5,
    mass: 8,
    bounty: 30,
    lives: 2,
    hitH: 1.0,
    top: 1.95,
    dmg: 24,
    atkT: 1.4,
    eye: [3.4, 2.4, 0.4],
    scale: 1.5,
    regen: 0.035,
    death: 'flesh',
    cat: 'armor',
    tint: [0.83, 0.8, 2.0],
  },
  golem: {
    name: 'Golem',
    tip: 'Shrugs off arrows and is hard to slow.',
    hp: 470,
    spd: 0.62,
    rad: 0.5,
    mass: 9,
    bounty: 34,
    lives: 2,
    hitH: 1.1,
    top: 2.1,
    dmg: 26,
    atkT: 1.5,
    eye: [3.2, 2.6, 1.6],
    scale: 1.5,
    armor: 0.35,
    slowRes: 0.5,
    death: 'rock',
    cat: 'armor',
  },
  brood: {
    name: 'Brood mother',
    tip: 'Bursts into spiders when it falls.',
    hp: 230,
    spd: 0.92,
    rad: 0.55,
    mass: 5,
    bounty: 24,
    lives: 2,
    hitH: 0.45,
    top: 1.05,
    dmg: 14,
    atkT: 1.0,
    eye: [3.4, 0.3, 0.2],
    scale: 2.3,
    split: ['spider', 5],
    death: 'bug',
    tint: [0.7, 0.5, 0.6],
  },
  giant: {
    name: 'Bone Giant',
    tip: 'Slow and enormous. Hit it with everything.',
    hp: 1250,
    spd: 0.88,
    rad: 0.92,
    mass: 40,
    bounty: 200,
    lives: 5,
    hitH: 2.2,
    top: 4.0,
    dmg: 46,
    atkT: 1.7,
    eye: [5, 0.9, 0.2],
    scale: 2.7,
    boss: true,
    death: 'bones',
    blade: true,
    cat: 'armor',
  },
  ogre: {
    name: 'Ogre',
    tip: 'Smashes footmen aside.',
    hp: 1400,
    spd: 0.8,
    rad: 1.0,
    mass: 46,
    bounty: 200,
    lives: 5,
    hitH: 1.9,
    top: 3.4,
    dmg: 52,
    atkT: 1.8,
    eye: [4.5, 2.2, 0.3],
    scale: 2.6,
    boss: true,
    death: 'flesh',
    blade: true,
    cat: 'armor',
  },
  jotun: {
    name: 'Frost Jotun',
    tip: 'Its stomp freezes nearby towers.',
    hp: 1150,
    spd: 0.8,
    rad: 1.0,
    mass: 46,
    bounty: 200,
    lives: 5,
    hitH: 1.9,
    top: 3.6,
    dmg: 52,
    atkT: 1.8,
    eye: [0.8, 2.4, 4],
    scale: 2.75,
    boss: true,
    stomp: { every: 10, r: 5.2, stun: 1.8 },
    death: 'flesh',
    blade: true,
    cat: 'armor',
    tint: [1.0, 1.25, 3.4],
  },
  queen: {
    name: 'Brood Queen',
    tip: 'Keeps hatching spiders.',
    hp: 1150,
    spd: 0.85,
    rad: 1.1,
    mass: 40,
    bounty: 200,
    lives: 5,
    hitH: 1.0,
    top: 2.0,
    dmg: 40,
    atkT: 1.5,
    eye: [3.8, 0.3, 0.9],
    scale: 4.2,
    boss: true,
    summon: { type: 'spider', n: 2, every: 8, max: 99, hp: 1 },
    death: 'bug',
    cat: 'armor',
    tint: [0.85, 0.55, 1.0],
  },
  colossus: {
    name: 'Magma Colossus',
    tip: 'Speeds up when it is nearly dead.',
    hp: 1250,
    spd: 0.7,
    rad: 1.05,
    mass: 60,
    bounty: 200,
    lives: 5,
    hitH: 2.2,
    top: 4.3,
    dmg: 60,
    atkT: 2.0,
    eye: [4, 1.6, 0.3],
    scale: 3.0,
    boss: true,
    armor: 0.85,
    slowRes: 0.3,
    enrage: [0.3, 1.25],
    death: 'rock',
    cat: 'armor',
    tint: [1.5, 0.5, 0.26],
  },
  king: {
    name: 'The Buried King',
    tip: 'Summons mummies to walk with him.',
    hp: 1250,
    spd: 0.86,
    rad: 0.92,
    mass: 40,
    bounty: 200,
    lives: 5,
    hitH: 2.2,
    top: 4.2,
    dmg: 46,
    atkT: 1.7,
    eye: [0.6, 3.0, 2.6],
    scale: 2.7,
    boss: true,
    summon: { type: 'mummy', n: 1, every: 9, max: 99, hp: 0.7 },
    death: 'bones',
    blade: true,
    cat: 'armor',
    tint: [1.2, 1.0, 0.55],
  },
}

export function spawnMonster(
  type: string,
  o: {
    hpMul?: number
    s?: number
    lat?: number
    spdMul?: number
    radMul?: number
    pop?: number
  } = {},
) {
  const B = G.B,
    def = MON[type]!,
    hpMul = o.hpMul || 1,
    bt = B.bio.tints
  const m: Monster = {
    type,
    def,
    hp: def!.hp * hpMul,
    maxHp: def!.hp * hpMul,
    s: o.s === undefined ? 0.7 + rnd() * 0.5 : o.s,
    lat: o.lat === undefined ? rr(-0.85, 0.85) : o.lat,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    ph: rnd() * 6,
    mv: 1,
    vf: def!.spd,
    spdNow: def!.spd,
    spdMul: rr(0.93, 1.07) * (o.spdMul || 1),
    slowT: 0,
    slowF: 0,
    flash: 0,
    flinch: 0,
    atk: -1,
    cd: rr(0.1, 0.5),
    foe: null,
    prog: 0,
    vis: false,
    dead: false,
    dying: 0,
    ks: 0,
    kl: 0,
    hop: rnd(),
    rad: def!.rad * (o.radMul || 1),
    mass: def!.mass,
    hitH: def!.hitH,
    scale: def!.scale * rr(0.95, 1.05),
    fly: !!def!.fly,
    torch: false,
    flame: null,
    tint: (bt && bt[type]) || def!.tint || null,
    men: 0,
    struck: false,
    step: 0,
    alive: true,
    lI: 0,
    lx: 0,
    ly: 0,
    lz: 0,
    lseed: rnd() * 9,
    vx: 0,
    vz: 0,
    pop: o.pop || 0,
    haste: 0,
    hitAt: -9,
    beat: rnd() * 6,
    eth: false,
    gT: rnd() * 4,
    cast: 0,
    sumN: 0,
    sumT: def!.summon ? def!.summon.every * rr(0.45, 0.7) : 0,
    stT: def!.stomp ? def!.stomp.every * 0.6 : 0,
    rage: false,
  }
  m.home = m.lane = m.lat
  if (type === 'skel' && rnd() < 0.26) {
    m.torch = true
    m.flame = addFlame({ x: 0, y: -50, z: 0, size: 0.36, embers: 0.45, glow: 0.8 })
    m.lI = 30
  }
  if (type === 'bomber') {
    m.torch = true
    m.flame = addFlame({ x: 0, y: -50, z: 0, size: FUSE.size, embers: 0.7, glow: FUSE.glow })
    m.lI = FUSE.light
  }
  if (type === 'skel') m.tint = rnd() < 0.3 ? [0.9, 0.86, 0.74] : null
  if (def!.glow) {
    m.glowL = true
    m.lI = def!.glow
    m.lCol = B.bio.wispHex || 0xb0a0ff
  }
  if (m.fly) {
    const c = B.cave
    m.x = c.x + rr(-0.5, 0.5)
    m.z = c.z + rr(-1, 1)
    m.y = c.y + 2.2
    m.s = c.s + rr(0, 0.6)
    m.alt = rr(def!.alt![0], def!.alt![1])
    m.side = rr(-1.1, 1.1) * (def!.glow ? 1.4 : 1)
    m.vis = true
  } else {
    const p = pathAt(B, m.s, _ap)
    m.x = p.x - p.tz * m.lat
    m.z = p.z + p.tx * m.lat
    m.y = p.y
  }
  if (m.vis) UI.sawMonster(type)
  G.mons.push(m)
  return m
}
export function removeMonster(m: Monster) {
  monsterGone(G.jam, m)
  m.dead = true
  m.alive = false
  if (m.flame) {
    removeFlame(m.flame)
    m.flame = null
  }
  if (m.foe) {
    m.foe = null
  }
}

function dropCoins(x: number, y: number, z: number, bounty: number, n: number) {
  G.gold += bounty
  addGold(TOTALS, bounty)
  const each = bounty / n
  for (let i = 0; i < n; i++) {
    _tm.compose(
      _tv.set(x + rr(-0.15, 0.15), y + 0.3, z + rr(-0.15, 0.15)),
      _tq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize(),
      _ts.set(1, 1, 1),
    )
    const d = addDebris(
      KIT.coin,
      _tm,
      null,
      rr(-1.6, 1.6),
      rr(3.6, 6.2),
      rr(-1.6, 1.6),
      rr(8, 16),
      3,
      { coin: rr(0.5, 0.8), bounce: 0.5 },
    )
    if (d) d.value = each
    else UI.state.goldShown += each
  }
}
function blastAround(m: Monster, ex: NonNullable<MonDef['explode']>) {
  fxExplosion(m.x, m.y + 0.3, m.z, 0.62)
  sfx('explode', m.x, m.z, 0.8, rnd())
  for (const o of G.mons) {
    if (o === m || o.dead || o.fly || o.hp <= 0) continue
    const d = Math.hypot(o.x - m.x, o.z - m.z)
    if (d < ex.r + o.rad)
      hitMonster(
        o,
        ex.dmg * (1 - (0.5 * d) / (ex.r + o.rad)),
        'blast',
        (o.x - m.x) / (d || 1),
        (o.z - m.z) / (d || 1),
        null,
      )
  }
  for (const f of G.men) {
    if (f.dead) continue
    const d = Math.hypot(f.x - m.x, f.z - m.z)
    if (d < ex.r) {
      f.hp -= ex.men * G.dmgMul * 0.6
      f.flash = 1
      f.flinch = 1
      if (f.hp <= 0) killFootman(f, (f.x - m.x) / (d || 1), (f.z - m.z) / (d || 1))
    }
  }
}
function rockBurst(m: Monster, ix: number, iz: number, up: number) {
  const sc = m.scale
  shatter((e) => rigMonster(e), m, [ix + m.vx * 0.4, 1.4 * up, iz + m.vz * 0.4], {
    spread: 1.8,
    life: 0.9,
  })
  sfx('hammer', m.x, m.z, 1, rnd())
  fxDust(m.x, m.y + 0.2, m.z, 6 + Math.round(sc * 3), 0.7 * sc, { speed: 2.4 })
  for (let i = 0; i < 5; i++) {
    _tm.compose(
      _tv.set(m.x + rr(-0.3, 0.3) * sc, m.y + rr(0.2, 1) * sc, m.z + rr(-0.3, 0.3) * sc),
      _tq.identity(),
      _ts.setScalar(rr(0.6, 1.2)),
    )
    addDebris(
      KIT.rubble,
      _tm,
      m.tint,
      rr(-2.5, 2.5) + ix,
      rr(2, 4.5),
      rr(-2.5, 2.5) + iz,
      rr(3, 9),
      rr(2.5, 4),
    )
  }
}
function ghostBurst(m: Monster, ix: number, iz: number) {
  shatter((e) => rigMonster(e), m, [ix * 0.4, 2.2, iz * 0.4], { spread: 0.8, life: 0.45 })
  sfx('batScreech', m.x, m.z, 0.45, 0.1)
  fxTimed(5, m.x, m.y + 0.8, m.z, 2.4, 2.4, 0.5, 1.1, 2.2, 0.9, 0.3)
  for (let i = 0; i < 6; i++)
    fxSmoke(
      m.x + rr(-0.2, 0.2),
      m.y + rr(0.2, 1.2),
      m.z + rr(-0.2, 0.2),
      rr(-0.5, 0.5),
      rr(0.6, 1.6),
      rr(-0.5, 0.5),
      rr(0.6, 1.1),
      0.4,
      0.7,
      0.3,
      0.42,
      0.6,
      0.4,
      { drag: 1.5, rise: 0.3 },
    )
}
function gooBurst(m: Monster, ix: number, iz: number) {
  const B = G.B,
    t = m.type,
    sc = m.scale
  const big = t === 'slime',
    n = big ? 14 : 7
  for (let i = 0; i < n; i++) {
    _tm.compose(
      _tv.set(m.x + rr(-0.2, 0.2) * sc, m.y + rr(0.1, 0.5) * sc, m.z + rr(-0.2, 0.2) * sc),
      _tq.identity(),
      _ts.setScalar(rr(0.8, 1.8) * sc),
    )
    addDebris(KIT.goo, _tm, null, rr(-3, 3) + ix, rr(2, 5.5), rr(-3, 3) + iz, 0, 2, { goo: 1 })
  }
  FX.decals.add(B.heightAt, m.x, m.z, 0.95 * sc + 0.2, 0.012, 0.034, 0.014, 0.75, 22)
  fxTimed(4, m.x, m.y + 0.08, m.z, 2.6 * sc, 2.6 * sc, 0.25, 0.8, 0.2, 0.6, 0.3, { ground: true })
  for (let i = 0; i < 5; i++)
    fxSmoke(
      m.x,
      m.y + 0.3,
      m.z,
      rr(-1, 1),
      rr(0.5, 1.5),
      rr(-1, 1),
      rr(0.4, 0.8),
      0.35 * sc,
      0.5,
      0.12,
      0.3,
      0.12,
      0.5,
      { drag: 3 },
    )
  sfx('squelch', m.x, m.z, 0.8, big ? 0.8 : 0.2)
}
function deathBurst(m: Monster, kind: string, ix: number, iz: number, up: number) {
  const B = G.B,
    dth = m.def.death,
    sc = m.scale
  if (dth === 'bones') {
    shatter((e) => rigMonster(e), m, [ix, 1.2 * up, iz], {
      spread: kind === 'blast' ? 2.6 : 1.5,
      up,
    })
    sfx('boneRattle', m.x, m.z, 0.8, rnd())
    fxDust(m.x, m.y + 0.1, m.z, 3, 0.6, { a: 0.35 })
  } else if (dth === 'fur') {
    shatter((e) => rigMonster(e), m, [ix, 2.2 * up, iz], { spread: 1.2, life: 0.6 })
    sfx('ratSqueal', m.x, m.z, 0.55, rnd())
    fxDust(m.x, m.y + 0.1, m.z, 2, 0.4, { a: 0.3 })
  } else if (dth === 'bat') {
    shatter((e) => rigMonster(e), m, [ix + m.vx * 0.5, 0.5, iz + m.vz * 0.5], {
      spread: 1.0,
      life: 0.7,
    })
    sfx('batScreech', m.x, m.z, 0.6, rnd())
  } else if (dth === 'flesh') {
    shatter((e) => rigMonster(e), m, [ix, 1.6 * up, iz], { spread: 1.5, life: 0.7, up })
    sfx('squelch', m.x, m.z, 0.7, 0.5)
    fxDust(m.x, m.y + 0.1, m.z, 3 + Math.round(sc * 2), 0.5 * sc + 0.3, { a: 0.35 })
    FX.decals.add(B.heightAt, m.x, m.z, 0.5 * sc + 0.3, 0.03, 0.012, 0.012, 0.6, 16)
  } else if (dth === 'bug') {
    shatter((e) => rigMonster(e), m, [ix, 1.8 * up, iz], { spread: 1.6, life: 0.55 })
    sfx('squelch', m.x, m.z, 0.5, 0.9)
    FX.decals.add(B.heightAt, m.x, m.z, 0.35 * sc + 0.15, 0.02, 0.03, 0.012, 0.6, 14)
    for (let i = 0; i < 3; i++)
      fxSmoke(
        m.x,
        m.y + 0.15,
        m.z,
        rr(-1, 1),
        rr(0.4, 1),
        rr(-1, 1),
        rr(0.3, 0.6),
        0.25 * sc,
        0.4,
        0.14,
        0.22,
        0.1,
        0.45,
        { drag: 3 },
      )
  } else if (dth === 'rock') {
    rockBurst(m, ix, iz, up)
  } else if (dth === 'ghost') {
    ghostBurst(m, ix, iz)
  } else if (dth === 'wisp') {
    const c = m.tint || [1, 1, 1]
    fxTimed(5, m.x, m.y, m.z, 1.5, 1.5, c[0] * 2, c[1] * 2, c[2] * 2, 0.9, 0.22)
    fxSparks(m.x, m.y, m.z, 7, 3.2, c[0] * 2.4, c[1] * 2.4, c[2] * 2.4, { size: 0.05, grav: 2 })
    sfx('ignite', m.x, m.z, 0.35, rnd())
  } else {
    gooBurst(m, ix, iz)
  }
}
export function killMonster(m: Monster, kind: string, dx: number, dz: number, tower: Tower | null) {
  const def = m.def
  if (tower) tower.kills++
  if (def.boss) {
    m.dying = 1.9
    m.hp = 0
    m.foe = null
    G.slowmo = 1.4
    sfx('roar', m.x, m.z, 1, 1)
    return
  }
  G.slain++
  addSlain(TOTALS)
  G.waveKills++
  const ix = (dx || 0) * 2.2,
    iz = (dz || 0) * 2.2,
    up = kind === 'blast' ? 1.7 : 1
  deathBurst(m, kind, ix, iz, up)
  if (def.split && G.mons.length < 90) {
    const [ty, n] = def.split
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0
      spawnMonster(ty, {
        s: Math.max(0.5, m.s - 0.15 - 0.1 * Math.abs(u)),
        lat: clamp(m.lat + u * 0.34, -0.95, 0.95),
        hpMul: m.maxHp / def.hp,
        pop: 1,
      }).kl = u * 2.2
    }
  }
  if (m.torch && m.flame) fxEmbers(m.flame.x, m.flame.y, m.flame.z, 8, 0.15)
  dropCoins(
    m.x,
    m.y + m.hitH * 0.6,
    m.z,
    Math.round(def.bounty * G.bountyMul),
    clamp(Math.round(def.bounty / 3), 1, 6),
  )
  removeMonster(m)
  if (def.explode) blastAround(m, def.explode)
}
function finishBoss(m: Monster) {
  G.slain++
  addSlain(TOTALS)
  G.waveKills++
  shatter((e) => rigMonster(e), m, [0, 2.5, 0], { spread: 3.4, up: 1.5, life: 1.5, hold: 0.25 })
  fxDust(m.x, m.y + 0.2, m.z, 26, 2.4, { speed: 4.5, life: 1.6 })
  fxExplosion(m.x, m.y + 1, m.z, 0.9)
  FX.shake = 1.2
  FX.decals.add(G.B.heightAt, m.x, m.z, 2.6, 0.02, 0.017, 0.015, 0.8, 60)
  sfx('bossDie', m.x, m.z, 1.2, 1)
  dropCoins(m.x, m.y + 1.4, m.z, Math.round(m.def.bounty * G.bountyMul), 26)
  removeMonster(m)
}

const SKEL_EYE = [0.058, 0.185, 0.152, 0.07],
  OGRE_EYE = [0.055, 0.125, 0.15, 0.06],
  BUG_EYE = [0.05, 0.055, 0.19, 0.035]
const RIGS: Record<string, (m: Monster) => THREE.Matrix4> = {
  skel(m) {
    m.weapon = KIT.item.sword
    m.shamble = true
    return rigHuman(KIT.skel, SPEC.skel!, m)
  },
  knight(m) {
    m.weapon = KIT.item.sword
    m.wScale = 1.2
    m.shield = KIT.item.shieldR
    m.helm = true
    m.plate = true
    return rigHuman(KIT.skel, SPEC.skel!, m)
  },
  giant(m) {
    m.weapon = KIT.item.greatsword
    m.wScale = 1.1
    m.heavy = true
    return rigHuman(KIT.giant, SPEC.skel!, m)
  },
  ogre(m) {
    m.weapon = KIT.item.club
    m.wScale = 1.2
    m.heavy = true
    return rigHuman(KIT.ogre, SPEC.ogre!, m)
  },
  rat: rigRat,
  bat: (m) => rigBat(m),
  slime: rigSlime,
  slimelet: rigSlime,
  ghoul(m) {
    m.claw = true
    return rigHuman(KIT.ogre, SPEC.ogre!, m)
  },
  brute(m) {
    m.weapon = KIT.item.club
    m.wScale = 1.1
    m.heavy = true
    return rigHuman(KIT.ogre, SPEC.ogre!, m)
  },
  jotun(m) {
    m.weapon = KIT.item.iceclub
    m.wScale = 1.3
    m.heavy = true
    return rigHuman(KIT.ogre, SPEC.ogre!, m)
  },
  golem(m) {
    m.heavy = true
    return rigHuman(KIT.golem, SPEC.golem!, m)
  },
  colossus(m) {
    m.heavy = true
    return rigHuman(KIT.golem, SPEC.golem!, m)
  },
  necro(m) {
    m.weapon = KIT.item.staff
    m.staff = true
    m.hood = true
    m.robe = true
    return rigHuman(KIT.skel, SPEC.skel!, m)
  },
  drummer(m) {
    m.weapon = KIT.item.stick
    m.drum = true
    m.standard = true
    return rigHuman(KIT.skel, SPEC.skel!, m)
  },
  bomber(m) {
    m.keg = true
    return rigHuman(KIT.skel, SPEC.skel!, m)
  },
  mummy(m) {
    m.shamble = true
    m.wraps = true
    return rigHuman(KIT.skel, SPEC.skel!, m)
  },
  king(m) {
    m.weapon = KIT.item.khopesh
    m.wScale = 1.25
    m.heavy = true
    m.crown = true
    m.wraps = true
    return rigHuman(KIT.giant, SPEC.skel!, m)
  },
  spider: rigSpider,
  scarab: rigSpider,
  brood: rigSpider,
  queen: rigSpider,
  wolf: rigWolf,
  wraith: rigWraith,
  toad: rigToad,
  wisp: rigWisp,
  gargoyle: (m) => rigBat(m, KIT.garg, 0.1, 0.06),
}
export function rigMonster(m: Monster) {
  return RIGS[m.type]!(m)
}
const EYES: Record<string, number[] | null> = {
  skel: SKEL_EYE,
  knight: SKEL_EYE,
  giant: [0.058, 0.185, 0.152, 0.075],
  ogre: OGRE_EYE,
  rat: [0.05, 0.03, 0.42, 0.05],
  bat: [0.04, 0.03, 0.16, 0.05],
  slime: [0.13, 0.2, 0.44, 0.08],
  slimelet: [0.13, 0.2, 0.44, 0.08],
  ghoul: OGRE_EYE,
  brute: OGRE_EYE,
  jotun: OGRE_EYE,
  golem: [0.04, 0.1, 0.17, 0.05],
  colossus: [0.04, 0.1, 0.17, 0.05],
  necro: SKEL_EYE,
  drummer: SKEL_EYE,
  bomber: SKEL_EYE,
  mummy: SKEL_EYE,
  king: [0.058, 0.185, 0.152, 0.075],
  spider: BUG_EYE,
  scarab: BUG_EYE,
  brood: [0.05, 0.055, 0.19, 0.022],
  queen: [0.05, 0.055, 0.19, 0.016],
  wolf: [0.05, 0.27, 0.63, 0.04],
  wraith: [0.045, 1.04, 0.17, 0.055],
  toad: [0.125, 0.345, 0.285, 0.035],
  gargoyle: [0.045, 0.15, 0.28, 0.045],
  wisp: null,
}
const FUSE = { size: 0.3, glow: 0.7, light: 26 }
// The fuse flares while the sapper's warning runs.
function flareFuse(m: Monster) {
  const lit = G.jam.source === m
  m.lI = FUSE.light * (lit ? 1.7 : 1)
  if (!m.flame) return
  m.flame.size = FUSE.size * (lit ? 1.8 : 1)
  m.flame.glow = FUSE.glow * (lit ? 1.6 : 1)
  // a deeper orange, so the flare doesn't burn out to white
  m.flame.g = lit ? 0.55 : 1
  m.flame.b = lit ? 0.3 : 1
}
function drawEyes(m: Monster, M: THREE.Matrix4, ey: number[], tw: number) {
  const c = m.def.eye,
    // a screeching gargoyle's eyes flare
    lit = m.type === 'gargoyle' && G.jam.source === m,
    f = lit ? 1.7 + 0.3 * Math.sin(G.t * 14) : 1,
    sc = m.scale * (lit ? 1.25 : 1)
  for (const sg of [-1, 1]) {
    _tv.set(sg * ey[0]!, ey[1]!, ey[2]!).applyMatrix4(M)
    FX.add.push(
      _tv.x,
      _tv.y,
      _tv.z,
      ey[3]! * sc * 1.5,
      ey[3]! * sc * 1.5,
      0,
      0,
      c[0]! * f,
      c[1]! * f,
      c[2]! * f,
      tw,
      0,
      0,
      0,
      0,
    )
  }
  _tv.set(0, ey[1]!, ey[2]!).applyMatrix4(M)
  FX.add.push(
    _tv.x,
    _tv.y,
    _tv.z,
    ey[3]! * sc * 9,
    ey[3]! * sc * 9,
    0,
    0,
    c[0]! * 0.3,
    c[1]! * 0.3,
    c[2]! * 0.3,
    0.5 * tw,
    2,
    0,
    0,
    0,
  )
}
function drawTypeGlow(m: Monster, t: number, tw: number) {
  const sc = m.scale,
    ty = m.type
  if (ty === 'wisp') {
    const k = m.tint || [1, 1, 1]
    FX.add.push(m.x, m.y, m.z, 0.26, 0.26, 0, 0, k[0] * 2.2, k[1] * 2.2, k[2] * 2.2, tw, 0, 0, 0, 0)
    FX.add.push(
      m.x,
      m.y,
      m.z,
      1.5,
      1.5,
      0,
      0,
      k[0] * 0.5,
      k[1] * 0.5,
      k[2] * 0.5,
      0.5 * tw,
      2,
      0,
      0,
      0,
    )
    m.lx = m.x
    m.ly = m.y
    m.lz = m.z
    if (rnd() < 0.3)
      fxPart(
        m.x + rr(-0.05, 0.05),
        m.y + rr(-0.05, 0.05),
        m.z + rr(-0.05, 0.05),
        -m.vx * 0.2,
        rr(-0.2, 0.2),
        -m.vz * 0.2,
        rr(0.3, 0.6),
        0.05,
        k[0] * 1.6,
        k[1] * 1.6,
        k[2] * 1.6,
        { drag: 1 },
      )
  } else if (ty === 'wraith') {
    const a = m.eth ? 0.5 + 0.2 * Math.sin(t * 23) : 0.16
    FX.add.push(m.x, m.y + 0.75 * sc, m.z, 2.3 * sc, 2.6 * sc, 0, 0, 0.25, 0.55, 1.2, a, 2, 0, 0, 0)
    if (m.eth && rnd() < 0.3)
      fxPart(
        m.x + rr(-0.25, 0.25),
        m.y + rr(0.1, 1.3),
        m.z + rr(-0.25, 0.25),
        0,
        rr(0.3, 0.9),
        0,
        rr(0.3, 0.6),
        0.05,
        0.5,
        1.0,
        2.0,
        { drag: 0.5 },
      )
  } else if (ty === 'necro' || ty === 'queen' || ty === 'king') {
    if (m.cast > 0) {
      const g =
        ty === 'necro' ? [0.4, 1.6, 0.6] : ty === 'queen' ? [1.2, 0.5, 1.6] : [0.4, 1.5, 1.3]
      FX.add.push(
        m.x,
        m.y + m.hitH * 1.6,
        m.z,
        3.2 * m.cast * sc,
        3.2 * m.cast * sc,
        0,
        0,
        g[0]!,
        g[1]!,
        g[2]!,
        0.28 * m.cast,
        2,
        0,
        0,
        0,
      )
    }
  } else if (ty === 'colossus' && rnd() < (m.rage ? 0.5 : 0.12))
    fxPart(
      m.x + rr(-0.7, 0.7),
      m.y + rr(0.6, 3),
      m.z + rr(-0.7, 0.7),
      rr(-0.3, 0.3),
      rr(0.6, 1.8),
      rr(-0.3, 0.3),
      rr(0.6, 1.2),
      rr(0.05, 0.08),
      2.6,
      0.9,
      0.15,
      { drag: 0.3, wob: 1, rise: 0.3 },
    )
}
export function drawMonster(m: Monster, t: number) {
  const M = rigMonster(m),
    ey = EYES[m.type],
    sc = m.scale,
    tw = 0.8 + 0.2 * Math.sin(t * 9 + m.lseed * 7)
  if (ey) drawEyes(m, M, ey, tw)
  drawTypeGlow(m, t, tw)
  if (m.type === 'bomber') flareFuse(m)
  if (m.torch && m.flame) {
    const p = RIGOUT.torch
    m.flame.x = p.x
    m.flame.y = p.y
    m.flame.z = p.z
    m.lx = p.x
    m.ly = p.y + 0.2
    m.lz = p.z
  }
  if (m.slowT > 0 && rnd() < 0.2) {
    const a = rnd() * TAU
    fxBolt(
      [m.x, m.y + m.hitH, m.z],
      [
        m.x + Math.cos(a) * m.rad * 1.4,
        m.y + m.hitH + rr(-0.3, 0.4),
        m.z + Math.sin(a) * m.rad * 1.4,
      ],
      0.08,
      [0.4, 0.65, 1.3],
      0.028,
    )
  }
  if (m.vis || m.fly)
    G.hbars.push({
      x: m.x,
      y: m.y + (m.def.top * sc) / m.def.scale + 0.22,
      z: m.z,
      f: sat(m.hp / m.maxHp),
      boss: !!m.def.boss,
      man: false,
      name: m.def.boss ? m.def.name : null,
    })
}

export function spawnFootman(tower: Tower) {
  const d = tower.def,
    lvl = tower.lvl,
    door = tower.w(tower.mounts.door, {} as XYZ)
  const used = tower.men.map((f) => f.slot)
  let slot = 0
  while (used.includes(slot)) slot++
  const f: Footman = {
    isMan: true,
    tower,
    slot,
    x: door.x,
    y: door.y,
    z: door.z,
    yaw: tower.yaw,
    ph: 0,
    mv: 0,
    atk: -1,
    flinch: 0,
    flash: 0,
    hp: d.hp![lvl]!,
    maxHp: d.hp![lvl]!,
    dmg: d.dmg[lvl]!,
    rad: 0.26,
    mass: 7,
    s: tower.pad.s,
    lat: 0,
    onRoad: false,
    state: 'march',
    target: null,
    cd: rr(0.2, 0.6),
    torch: slot === 0,
    gone: false,
    dead: false,
    vf: 0,
    scale: 0.9 + lvl * 0.05,
    struck: false,
    alive: true,
    lI: slot === 0 ? 32 : 0,
    lx: 0,
    ly: 0,
    lz: 0,
    lseed: rnd() * 9,
    flame: null,
    leave: false,
    lvlUp: false,
    weapon: null,
    shield: null,
    age: 0,
    foes: 0,
  }
  footmanPath(f, tower)
  if (f.torch)
    f.flame = addFlame({ x: door.x, y: -50, z: door.z, size: 0.34, embers: 0.45, glow: 0.8 })
  tower.men.push(f)
  G.men.push(f)
  return f
}
function footmanPath(f: Footman, tw: Tower) {
  const d = tw.def
  f.knight = tw.path === 'knights'
  f.swift = !!d.swift
  f.hold = d.hold || 2
  f.dodge = d.dodge || 0
  f.scale = (0.9 + Math.min(tw.lvl, 2) * 0.05) * (f.knight ? 1.08 : f.swift ? 0.94 : 1)
  f.tint = f.knight ? [0.92, 0.95, 1.05] : f.swift ? [0.5, 0.46, 0.58] : null
}
function killFootman(f: Footman, dx: number, dz: number) {
  f.dead = true
  f.alive = false
  f.gone = true
  if (f.flame) {
    fxEmbers(f.flame.x, f.flame.y, f.flame.z, 6, 0.1)
    removeFlame(f.flame)
    f.flame = null
  }
  dressFootman(f)
  shatter((e) => rigHuman(KIT.foot, SPEC.foot!, e), f, [(dx || 0) * 1.6, 0.8, (dz || 0) * 1.6], {
    spread: 0.9,
    life: 0.8,
  })
  fxDust(f.x, f.y + 0.1, f.z, 3, 0.5, { a: 0.35 })
  sfx('footmanDie', f.x, f.z, 0.8)
}
function slotPos(f: Footman, out: PathOut) {
  const B = G.B,
    n = f.tower.def.n![f.tower.lvl],
    lat = (n === 2 ? [-0.48, 0.48] : [-0.66, 0, 0.66])[f.slot % n!] || 0
  const p = pathAt(B, f.tower.pad.s, out)
  p.x += -p.tz * lat
  p.z += p.tx * lat
  return p
}
const _fp = { x: 0, y: 0, z: 0, tx: 0, tz: 0 }
function footmanThink(f: Footman, dt: number) {
  const B = G.B,
    tw = f.tower
  f.age += dt
  if (f.lvlUp) {
    f.lvlUp = false
    const d = tw.def,
      r = f.hp / f.maxHp
    f.maxHp = d.hp![tw.lvl]!
    f.hp = f.maxHp * Math.max(r, 0.6)
    f.dmg = d.dmg[tw.lvl]!
    footmanPath(f, tw)
  }
  if (!tw.alive) f.leave = true
  let gx,
    gz,
    face = null,
    speed = f.swift ? 3.4 : 2.1,
    fighting = false
  const reachS = f.swift ? 3.6 : 2.5
  const rally = slotPos(f, _fp),
    rs = tw.pad.s
  if (f.leave) {
    f.gone = true
    f.alive = false
    if (f.flame) {
      removeFlame(f.flame)
      f.flame = null
    }
    fxDust(f.x, f.y + 0.3, f.z, 4, 0.6)
    return
  }
  let m = f.target
  if (m && (m.dead || m.hp <= 0 || Math.abs(m.s - rs) > reachS + 0.5 || m.dying)) {
    if (m.foe === f) m.foe = null
    m.men = Math.max(0, m.men - 1)
    m = f.target = null
  }
  if (!m && f.state !== 'march') {
    let best = null,
      bd = 1e9
    for (const q of G.mons) {
      if (q.dead || q.fly || q.hp <= 0 || !q.vis || q.dying || (q.def.ghost && !f.swift)) continue
      if (Math.abs(q.s - rs) > reachS) continue
      const d = dist2(f.x, f.z, q.x, q.z) + q.men * 6 - (f.swift && q.def.slip ? 2 : 0)
      if (d < bd) {
        bd = d
        best = q
      }
    }
    if (best) {
      m = f.target = best
      best.men++
    }
  }
  if (m) {
    const p = pathAt(B, m.s, _ap),
      reach = m.rad + f.rad + 0.14
    gx = m.x + p.tx * reach
    gz = m.z + p.tz * reach
    const d = Math.hypot(m.x - f.x, m.z - f.z)
    face = Math.atan2(m.x - f.x, m.z - f.z)
    if (d < reach + 0.3) {
      fighting = true
      if (!m.foe && !m.def.slip) m.foe = f
      if (d < reach + 0.12) {
        gx = f.x
        gz = f.z
      }
    }
  } else {
    gx = rally.x
    gz = rally.z
    if (f.state === 'march' && Math.hypot(gx - f.x, gz - f.z) < 0.2) f.state = 'ready'
  }
  const dx = gx - f.x,
    dz = gz - f.z,
    dl = Math.hypot(dx, dz)
  if (dl > 0.06) {
    const st = Math.min(dl, speed * dt)
    f.x += (dx / dl) * st
    f.z += (dz / dl) * st
    f.ph += st * 6.2
    f.mv = damp(f.mv, 1, 12, dt)
    if (!fighting) face = Math.atan2(dx, dz)
  } else {
    f.mv = damp(f.mv, 0, 10, dt)
    if (!m) {
      const p = pathAt(B, rs, _ap)
      face = Math.atan2(-p.tx, -p.tz)
    }
  }
  if (face !== null) f.yaw = angDamp(f.yaw, face, 12, dt)
  f.cd -= dt
  if (f.atk >= 0) {
    f.atk += dt / (f.swift ? 0.36 : 0.58)
    if (f.atk >= 0.5 && !f.struck) {
      f.struck = true
      if (m && !m.dead && Math.hypot(m.x - f.x, m.z - f.z) < m.rad + f.rad + 0.75)
        strike(f, m, f.dmg, true)
    }
    if (f.atk >= 1) {
      f.atk = -1
      f.cd = (f.swift ? rr(0.1, 0.2) : rr(0.3, 0.5)) / runEffects().speed
    }
  } else if (fighting && f.cd <= 0) {
    f.atk = 0
    f.struck = false
  }
  f.flash = Math.max(0, f.flash - dt * 7)
  f.flinch = Math.max(0, f.flinch - dt * 4.5)
  const q = pathNear(B, f.x, f.z, f.s, 20)
  f.s = q.s
  f.lat = q.lat
  f.onRoad = Math.abs(q.lat) < ROAD_HALF + 0.3
  f.y = f.onRoad ? B.py[q.i]! + 0.03 : B.heightAt(f.x, f.z)
}
function strike(a: Monster | Footman, b: Monster | Footman, dmg: number, byMan: boolean) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l = Math.hypot(dx, dz) || 1,
    mx = (a.x + b.x) / 2,
    mz = (a.z + b.z) / 2,
    big = !!(a.def && a.def.boss)
  const my = a.y + (byMan ? 0.85 : (a.hitH || 0.7) * (big ? 0.6 : 1)) + 0.1
  const rx = Math.cos(CAM.yaw),
    rz = -Math.sin(CAM.yaw),
    se = Math.sin(CAM.elev),
    ux = -se * Math.sin(CAM.yaw),
    uz = -se * Math.cos(CAM.yaw)
  const rot = Math.atan2(dx * ux + dz * uz, dx * rx + dz * rz)
  const blade = byMan || (a.def && a.def.blade) || big
  if (blade)
    fxTimed(
      7,
      mx,
      my,
      mz,
      big ? 4.2 : 1.55,
      big ? 4.2 : 1.55,
      byMan ? 2.2 : 2.0,
      byMan ? 2.2 : 1.7,
      byMan ? 2.4 : 1.3,
      0.9,
      0.2,
      { rot },
    )
  if (byMan) {
    const metal = !!b.def!.armor || (b.def!.death === 'bones' && rnd() < 0.4)
    fxSparks(b.x - (dx / l) * b.rad, my, b.z - (dz / l) * b.rad, metal ? 7 : 3, 3.6, 3, 2.3, 1.2, {
      size: 0.055,
      grav: 7,
    })
    sfx(metal ? 'clash' : 'slash', mx, mz, 0.7, rnd())
    hitMonster(b as Monster, dmg, a.swift ? 'shadow' : 'sword', dx / l, dz / l, a.tower!)
    a.tower!.recent += dmg * 0.5
  } else {
    if (big) {
      fxDust(b.x, b.y + 0.1, b.z, 10, 1.4, { speed: 3 })
      FX.shake = Math.min(1.2, FX.shake + 0.5)
      sfx('bossStep', b.x, b.z, 1, 1)
      fxTimed(4, b.x, b.y + 0.08, b.z, 4.5, 4.5, 1.2, 0.9, 0.6, 0.5, 0.35, { ground: true })
    }
    const hitList = big
      ? G.men.filter((f) => !f.dead && Math.hypot(f.x - b.x, f.z - b.z) < 1.5)
      : [b]
    for (const f of hitList) {
      if (f.dodge && rnd() < f.dodge) {
        fxTimed(7, f.x, f.y + 0.9, f.z, 1.1, 1.1, 0.8, 0.7, 1.1, 0.5, 0.14, { rot: rnd() * TAU })
        continue
      }
      f.hp -= dmg
      f.flash = 1
      f.flinch = 1
      if (!f.torch && rnd() < 0.65) {
        fxSparks(f.x - (dx / l) * 0.2, my, f.z - (dz / l) * 0.2, 5, 3.2, 3, 2.3, 1.3, {
          size: 0.055,
          grav: 7,
        })
        if (f === b) sfx('clash', mx, mz, 0.6, rnd())
      } else if (f === b) sfx('slash', mx, mz, 0.55, rnd())
      if (f.hp <= 0) killFootman(f as Footman, dx / l, dz / l)
    }
  }
}
function dressFootman(f: Footman) {
  const I = KIT.item
  f.wScale = 1
  f.helm = f.plate = f.ahood = false
  if (f.knight) {
    f.weapon = I.blade!
    f.wScale = 1.12
    f.shield = f.torch ? null : I.shieldR!
    f.helm = true
    f.plate = true
  } else if (f.swift) {
    f.weapon = I.dagger!
    f.shield = f.torch ? null : I.dagger!
    f.ahood = true
  } else {
    f.weapon = I.blade!
    f.shield = f.torch ? null : I.shieldH!
  }
}
export function drawFootman(f: Footman) {
  dressFootman(f)
  rigHuman(KIT.foot, SPEC.foot!, f)
  if (f.torch && f.flame) {
    const p = RIGOUT.torch
    f.flame.x = p.x
    f.flame.y = p.y
    f.flame.z = p.z
    f.lx = p.x
    f.ly = p.y + 0.2
    f.lz = p.z
  }
  if (f.hp < f.maxHp)
    G.hbars.push({
      x: f.x,
      y: f.y + 1.55 * f.scale,
      z: f.z,
      f: sat(f.hp / f.maxHp),
      boss: false,
      man: true,
    })
}

const _units: (Monster | Footman)[] = []
const MAX_LAT = ROAD_HALF + 0.04
function updateMen(men: Footman[], dt: number) {
  for (let i = men.length - 1; i >= 0; i--) {
    const f = men[i]
    if (f!.gone) {
      swapRemove(men, i)
      continue
    }
    footmanThink(f!, dt)
    if (f!.gone) swapRemove(men, i)
  }
}
// everyone who takes up room on the road, and the haste that auras give
function gatherUnits(mons: Monster[], men: Footman[]) {
  _units.length = 0
  for (const m of mons) {
    m.haste = 0
    if (!m.dead && !m.fly && !m.def.ghost) _units.push(m)
  }
  for (const d of mons)
    if (!d.dead && d.def.aura && d.vis && !d.dying)
      for (const m of mons)
        if (m !== d && !m.dead && !m.fly && !m.def.boss && Math.abs(m.s - d.s) < d.def.aura[0])
          m.haste = d.def.aura[1]
  for (const f of men) if (!f.dead && f.onRoad) _units.push(f)
}
// slow and poison; true when the poison killed it
function tickStatus(m: Monster, dt: number) {
  m.flash = Math.max(0, m.flash - dt * 7)
  m.flinch = Math.max(0, m.flinch - dt * 4.2)
  if (m.slowT > 0) {
    m.slowT -= dt
    if (m.slowT <= 0) m.slowF = 0
  }
  if (m.poisonT! > 0 && !m.dying) {
    m.poisonT! -= dt
    const pb = m.poisonBy && m.poisonBy.alive ? m.poisonBy : null
    m.hp -= m.poisonD! * dt
    m.hitAt = G.t
    if (pb) {
      pb.dealt += m.poisonD! * dt
      pb.recent += m.poisonD! * dt
    }
    if ((m.vis || m.fly) && rnd() < dt * 7)
      fxPart(
        m.x + rr(-0.2, 0.2) * m.scale,
        m.y + (m.fly ? 0 : m.hitH) + rr(-0.1, 0.3),
        m.z + rr(-0.2, 0.2) * m.scale,
        rr(-0.1, 0.1),
        rr(0.3, 0.8),
        rr(-0.1, 0.1),
        rr(0.4, 0.8),
        rr(0.04, 0.07),
        0.5,
        2.2,
        0.35,
        { drag: 1, wob: 1, rise: 0.2 },
      )
    if (m.hp <= 0) {
      killMonster(m, 'poison', 0, 0, pb)
      return true
    }
  }
  return false
}
function tickDyingBoss(m: Monster, dt: number) {
  m.dying -= dt
  m.flinch = 0.5 + 0.5 * Math.sin(m.dying * 22)
  m.mv = 0
  m.atk = -1
  m.y -= dt * 0.12
  if (rnd() < dt * 14)
    fxDust(m.x + rr(-0.8, 0.8), m.y + rr(0.4, 2.6), m.z + rr(-0.8, 0.8), 1, 0.7, { a: 0.4 })
  if (m.dying <= 0) finishBoss(m)
}
function detonate(m: Monster) {
  m.hp = 0
  killMonster(m, 'blast', 0, 0, null)
}
function screech(m: Monster) {
  sfx('batScreech', m.x, m.z, 0.8)
  lightFlash(m.x, m.y, m.z, 0xff7a2a, 220, 0.4, 12)
  fxEmbers(m.x, m.y, m.z, 14, 0.4)
}
function tickTowerJam(dt: number) {
  const src = G.jam.source,
    tw = tickJam(G.jam, dt)
  if (!tw) return
  tw.stun = Math.max(tw.stun || 0, JAM.time)
  tw.jam = true
  if (src!.type === 'bomber') detonate(src!)
  else screech(src!)
}
function useAbilities(m: Monster, mons: Monster[], dt: number) {
  const def = m.def
  if (def.regen && m.hp < m.maxHp && G.t - m.hitAt > 2.2)
    m.hp = Math.min(m.maxHp, m.hp + m.maxHp * def.regen * dt)
  if (def.ghost) {
    m.gT = (m.gT + dt) % (def.ghost[0] + def.ghost[1])
    m.eth = m.gT < def.ghost[0]
  }
  if (def.aura) {
    const b0 = m.beat
    m.beat += dt * 7.5
    if (m.vis && Math.floor(m.beat / TAU) !== Math.floor(b0 / TAU))
      fxTimed(
        4,
        m.x,
        m.y + 0.08,
        m.z,
        def.aura[0] * 1.5,
        def.aura[0] * 1.5,
        1.4,
        0.5,
        0.2,
        0.22,
        0.5,
        { ground: true },
      )
  }
  if (m.cast > 0) m.cast = Math.max(0, m.cast - dt * 1.1)
  if (def.summon && m.vis) {
    m.sumT -= dt
    if (m.sumT <= 0 && m.sumN < def.summon.max && mons.length < 78) {
      const sm = def.summon
      m.sumT = sm.every
      m.sumN++
      m.cast = 1
      sfx('ignite', m.x, m.z, 0.7, 0.3)
      for (let i = 0; i < sm.n; i++) {
        const q = spawnMonster(sm.type, {
          s: Math.max(0.5, m.s - 0.6 - 0.3 * i - (def.boss ? 1.2 : 0)),
          lat: clamp(m.lat + (i - (sm.n - 1) / 2) * 0.8 + rr(-0.1, 0.1), -0.9, 0.9),
          hpMul: (m.maxHp / def.hp) * sm.hp,
          pop: 1,
        })
        fxTimed(4, q.x, q.y + 0.08, q.z, 1.8, 1.8, 0.4, 1.6, 0.7, 0.6, 0.5, { ground: true })
        fxDust(q.x, q.y + 0.1, q.z, 4, 0.6, { a: 0.4, c: [0.2, 0.34, 0.24] })
      }
    }
  }
  if (def.stomp && m.vis) {
    m.stT -= dt
    if (m.stT <= 0) {
      const sp = def.stomp
      m.stT = sp.every
      FX.shake = Math.min(1.2, FX.shake + 0.8)
      sfx('bossStep', m.x, m.z, 1.2, 1)
      sfx('roar', m.x, m.z, 0.6, 0.4)
      fxTimed(4, m.x, m.y + 0.08, m.z, sp.r * 2, sp.r * 2, 0.6, 1.2, 2.2, 0.8, 0.7, {
        ground: true,
      })
      fxDust(m.x, m.y + 0.1, m.z, 16, 1.8, { speed: 4, c: [0.6, 0.7, 0.85] })
      lightFlash(m.x, m.y + 1.5, m.z, 0x8fc8ff, 300, 0.5, 16)
      for (const tw of G.towers)
        if (tw.alive && tw.state === 'active' && dist2(tw.x, tw.z, m.x, m.z) < sp.r * sp.r) {
          if (sp.stun >= (tw.stun || 0)) tw.jam = false
          tw.stun = Math.max(tw.stun || 0, sp.stun)
          fxTimed(5, tw.x, tw.y + 2, tw.z, 3, 3, 0.6, 1.2, 2.4, 0.9, 0.3)
        }
    }
  }
}
function wantedSpeed(m: Monster) {
  const def = m.def
  let want = def.spd * m.spdMul * (1 - m.slowF) * (1 + m.haste)
  if (def.frenzy) want *= 1 + def.frenzy * (1 - m.hp / m.maxHp)
  if (def.enrage && m.hp < m.maxHp * def.enrage[0]) {
    want *= def.enrage[1]
    if (!m.rage) {
      m.rage = true
      sfx('roar', m.x, m.z, 1, 0.9)
      fxEmbers(m.x, m.y + 2, m.z, 40, 1.2)
      FX.shake = Math.min(1.2, FX.shake + 0.6)
    }
  }
  return want
}
function hopPace(m: Monster, dt: number) {
  const def = m.def
  if (!def.hop) return 1
  if (!m.foe) m.hop = (m.hop + dt * def.hop[0] * (1 - m.slowF * 0.6)) % 1
  return m.hop > 0.22 && m.hop < 0.62 ? def.hop[1] : 0.1
}
function changeLane(m: Monster, maxLat: number) {
  const U = _units,
    nu = U.length
  const first = rnd() < 0.5 ? 1 : -1
  for (const d of [first * 0.5, -first * 0.5, first * 1.0, -first * 1.0]) {
    const cand = clamp(m.lat + d, -maxLat, maxLat)
    if (Math.abs(cand - m.lat) < 0.2) continue
    let free = true
    for (let j = 0; j < nu && free; j++) {
      const o = U[j]
      if (o === m) continue
      const ds = o!.s - m.s
      if (ds < -0.5 - o!.rad || ds > 1.3 + o!.rad) continue
      if (Math.abs(o!.lat - cand) < (m.rad + o!.rad) * 0.97) free = false
    }
    if (free) {
      m.lane = cand
      break
    }
  }
}
// slows behind whoever is ahead, picks a footman to fight and drifts to a free lane
function steer(
  m: Monster,
  men: Footman[],
  want: number,
  hopMul: number,
  maxLat: number,
  dt: number,
) {
  const def = m.def,
    U = _units,
    nu = U.length
  let v = want * hopMul,
    obstacle = null,
    og = 9
  if (def.boss) {
    if (!m.foe)
      for (const f of men)
        if (
          !f.dead &&
          f.onRoad &&
          f.s > m.s - 0.3 &&
          f.s - m.s < 1.9 &&
          Math.abs(f.lat - m.lat) < 1.4
        ) {
          m.foe = f
          break
        }
    if (m.foe) v *= 0.55
  } else if (m.foe) v = 0
  else if (!def.ghost)
    for (let j = 0; j < nu; j++) {
      const o = U[j]
      if (o === m || (def.slip && o!.isMan)) continue
      const ds = o!.s - m.s
      if (ds <= 0 || ds > 1.7 + m.rad + o!.rad) continue
      if (Math.abs(o!.lat - m.lat) > (m.rad + o!.rad) * 0.92) continue
      const gap = ds - (m.rad + o!.rad),
        lim = Math.max(0, (o!.vf || 0) + gap * 2.6)
      if (lim < v) {
        v = lim
        obstacle = o
        og = gap
      }
    }
  if (!m.foe && obstacle && obstacle.isMan && og < 0.3 && obstacle.foes < (obstacle.hold || 2))
    m.foe = obstacle
  if (obstacle && v < want * 0.55 && !m.foe) {
    if (m.laneT === undefined || m.laneT <= 0) {
      m.laneT = 0.35
      changeLane(m, maxLat)
    } else m.laneT -= dt
  } else if (!obstacle) m.lane = damp(m.lane!, m.home!, 0.25, dt)
  return v
}
function advance(m: Monster, v: number, want: number, maxLat: number, dt: number) {
  const def = m.def
  m.vf = v
  m.spdNow = damp(m.spdNow, want * (m.foe ? (def.boss ? 0.55 : 0) : 1), 3, dt)
  const kd = Math.exp(-7 * dt)
  m.s += (v - m.ks * 0) * dt + m.ks * dt
  m.lat += m.kl * dt
  m.ks *= kd
  m.kl *= kd
  m.lat += clamp(m.lane! - m.lat, -1.3 * dt, 1.3 * dt)
  m.lat = clamp(m.lat, -maxLat, maxLat)
  m.s = Math.max(0.3, m.s)
  const moved = v * dt
  if (def.death === 'fur' || def.death === 'bug')
    m.ph += moved * (def.boss ? 2.4 : def.death === 'bug' ? 9 / Math.sqrt(m.scale) : 7.5 / m.scale)
  else if (def.boss) m.ph += ((moved * 6.0) / m.scale) * 1.15
  else m.ph += (moved * 5.6) / (m.scale || 1)
  m.mv = damp(m.mv, sat(v / (want * 0.5 + 0.01)), 10, dt)
}
function tickAttack(m: Monster, dt: number) {
  const def = m.def
  m.cd -= dt
  if (m.atk >= 0) {
    m.atk += (dt / def.atkT) * 1.7
    if (m.atk >= 0.5 && !m.struck) {
      m.struck = true
      const f = m.foe
      if (f && !f.dead && Math.hypot(f.x - m.x, f.z - m.z) < m.rad + f.rad + (def.boss ? 1.4 : 0.8))
        strike(m, f, def.dmg * G.dmgMul, false)
    }
    if (m.atk >= 1) {
      m.atk = -1
      m.cd = def.atkT * rr(0.35, 0.5)
    }
  } else if (m.foe && m.cd <= 0) {
    m.atk = 0
    m.struck = false
    if (def.boss) sfx('roar', m.x, m.z, 0.5, 0.7)
  }
}
function bossStride(m: Monster) {
  const B = G.B,
    st = Math.floor(m.ph / PI)
  if (st !== m.step) {
    m.step = st
    const p = pathAt(B, m.s, _ap),
      sd = st & 1 ? 1 : -1
    const fxp = m.x - p.tz * sd * 0.5,
      fzp = m.z + p.tx * sd * 0.5
    fxDust(fxp, m.y + 0.05, fzp, 7, 1.0, { speed: 2.2 })
    FX.shake = Math.min(1.1, FX.shake + 0.4)
    sfx('bossStep', m.x, m.z, 1, 0.6)
    FX.decals.add(B.heightAt, fxp, fzp, 0.55, 0.02, 0.017, 0.015, 0.5, 9)
  }
}
function updateMonster(m: Monster, men: Footman[], mons: Monster[], dt: number) {
  if (tickStatus(m, dt)) return
  if (G.phase === 'play' && m.vis && !m.dead) pickTarget(G.jam, m, G.towers, G.level)
  if (m.fly) {
    updateBat(m, dt)
    return
  }
  const def = m.def,
    maxLat = Math.max(0, MAX_LAT - m.rad * 0.7)
  if (m.dying > 0) {
    tickDyingBoss(m, dt)
    return
  }
  if (m.foe && (m.foe.dead || m.foe.gone)) m.foe = null
  if (def.explode && m.foe) {
    detonate(m)
    return
  }
  useAbilities(m, mons, dt)
  const want = wantedSpeed(m),
    hopMul = hopPace(m, dt),
    v = steer(m, men, want, hopMul, maxLat, dt)
  advance(m, v, want, maxLat, dt)
  tickAttack(m, dt)
  if (def.boss && v > 0.05) bossStride(m)
  if (m.s >= G.B.L - 0.35) leak(m)
}
function countFoes(mons: Monster[]) {
  for (const u of _units) if (u.isMan) u.foes = 0
  for (const m of mons) if (!m.dead && m.foe) m.foe.foes++
}
function placeOnRoad(mons: Monster[]) {
  const B = G.B
  for (const m of mons) {
    if (m.dead || m.fly) continue
    const p = pathAt(B, m.s, _ap)
    m.x = p.x - p.tz * m.lat
    m.z = p.z + p.tx * m.lat
    m.y = p.y + 0.02 - (m.dying > 0 ? (1.9 - m.dying) * 0.15 : 0)
    m._tx = p.tx
    m._tz = p.tz
    m._x0 = m.x
    m._z0 = m.z
  }
}
function separateUnits() {
  const U = _units,
    nu = U.length
  for (let i = 0; i < nu; i++) {
    const a = U[i]
    if (a!.dead) continue
    for (let j = i + 1; j < nu; j++) {
      const b = U[j]
      if (b!.dead) continue
      const dx = b!.x - a!.x,
        dz = b!.z - a!.z,
        rs = a!.rad + b!.rad,
        d2 = dx * dx + dz * dz
      if (d2 >= rs * rs || d2 < 1e-6) continue
      const d = Math.sqrt(d2),
        ov = (rs - d) * 0.6,
        ma = a!.isMan ? (a!.target ? 9 : 4) : a!.mass,
        mb = b!.isMan ? (b!.target ? 9 : 4) : b!.mass,
        wa = mb / (ma + mb),
        wb = ma / (ma + mb)
      a!.x -= (dx / d) * ov * wa
      a!.z -= (dz / d) * ov * wa
      b!.x += (dx / d) * ov * wb
      b!.z += (dz / d) * ov * wb
    }
  }
}
function settleMonsters(mons: Monster[], dt: number) {
  const B = G.B,
    L = B.L
  for (const m of mons) {
    if (m.dead || m.fly) continue
    const dx = m.x - m._x0!,
      dz = m.z - m._z0!,
      maxLat = Math.max(0, MAX_LAT - m.rad * 0.7)
    if (dx || dz) {
      m.s = Math.max(0.3, m.s + clamp(dx * m._tx! + dz * m._tz!, -0.12, 0.12))
      m.lat = clamp(m.lat + (-dx * m._tz! + dz * m._tx!), -maxLat, maxLat)
    }
    const p = pathAt(B, m.s, _ap)
    m.x = p.x - p.tz * m.lat
    m.z = p.z + p.tx * m.lat
    let yaw = Math.atan2(p.tx, p.tz)
    if (m.foe) yaw = Math.atan2(m.foe.x - m.x, m.foe.z - m.z)
    m.yaw = angDamp(m.yaw, yaw, m.def.boss ? 4 : 9, dt)
    m.prog = m.s / L
    if (!m.vis && m.s > B.cave.s + 1.7) {
      m.vis = true
      UI.sawMonster(m.type)
    }
    if (m.pop > 0) m.pop = Math.max(0, m.pop - dt * 3)
  }
}
export function updateUnits(dt: number) {
  const mons = G.mons,
    men = G.men
  tickTowerJam(dt)
  updateMen(men, dt)
  gatherUnits(mons, men)
  for (const m of mons) if (!m.dead) updateMonster(m, men, mons, dt)
  countFoes(mons)
  placeOnRoad(mons)
  separateUnits()
  settleMonsters(mons, dt)
}
function updateBat(m: Monster, dt: number) {
  const B = G.B,
    b = B.beacon,
    def = m.def,
    v = def.spd * m.spdMul * (1 - m.slowF)
  m.s = Math.min(B.L, m.s + v * dt)
  const f = clamp(m.s / PATH_STEP, 0, B.n - 1.001),
    i = Math.floor(f),
    u = f - i,
    dxp = B.ax[i + 1]! - B.ax[i]!,
    dzp = B.az[i + 1]! - B.az[i]!,
    dl = Math.hypot(dxp, dzp) || 1
  const lat =
      m.side! + Math.sin(G.t * (def.glow ? 2.6 : 1.7) + m.lseed * 3) * (def.glow ? 0.7 : 0.45),
    e = sat((m.s - (B.L - 6)) / 6),
    e2 = e * e * (3 - 2 * e)
  const tx = lerp(lerp(B.ax[i]!, B.ax[i + 1]!, u) - (dzp / dl) * lat, b.x, e2),
    tz = lerp(lerp(B.az[i]!, B.az[i + 1]!, u) + (dxp / dl) * lat, b.z, e2)
  let vx = (tx - m.x) * 4,
    vz = (tz - m.z) * 4
  const sp = Math.hypot(vx, vz),
    cap = v * 2.2 + 0.5
  if (sp > cap) {
    vx *= cap / sp
    vz *= cap / sp
  }
  m.vx = damp(m.vx, vx, 8, dt)
  m.vz = damp(m.vz, vz, 8, dt)
  m.x += m.vx * dt
  m.z += m.vz * dt
  const ground = B.heightAt(m.x, m.z),
    k = sat((m.s - B.cave.s - 1.5) / 2.5)
  let top = Math.max(B.topAt(m.x, m.z), B.topAt(m.x + m.vx * 0.45, m.z + m.vz * 0.45))
  for (const t of G.towers)
    if (t.alive && dist2(t.x, t.z, m.x + m.vx * 0.3, m.z + m.vz * 0.3) < 3.2)
      top = Math.max(top, t.y + (t.mounts ? t.mounts.top : 2.5) + 0.4)
  let wantY =
    Math.max(ground + m.alt!, lerp(ground + m.alt!, top + (def.glow ? 0.45 : 0.7), k)) +
    (def.glow ? Math.sin(G.t * 2.3 + m.lseed * 5) * 0.3 : 0)
  wantY = lerp(wantY, b.y - 0.2, e2 * e2)
  m.y = damp(m.y, wantY, wantY > m.y ? 5 : 2.2, dt)
  if (sp > 0.05) m.yaw = angDamp(m.yaw, Math.atan2(m.vx, m.vz), 8, dt)
  m.ph += dt * def.flap!
  m.prog = (m.s / B.L) * 0.98
  if (e >= 1 && (dist2(b.x, b.z, m.x, m.z) < 0.8 || (m.endT = (m.endT || 0) + dt) > 3)) leak(m)
}
function leak(m: Monster) {
  const B = G.B,
    n = m.def.lives
  G.lives = Math.max(0, G.lives - n)
  G.leaks++
  G.waveLeaks++
  G.leakTypes[m.type] = (G.leakTypes[m.type] || 0) + n
  LT.beaconGutter = 1
  UI.state.hurt = 1
  if (m.fly) {
    fxSparks(m.x, m.y, m.z, 14, 5, 3, 1.4, 0.4)
    fxSmoke(m.x, m.y, m.z, 0, 1, 0, 1.2, 0.5, 0.8, 0.2, 0.2, 0.2, 0.6)
  } else {
    for (let i = 0; i < 6; i++)
      fxSmoke(
        m.x + rr(-0.3, 0.3),
        m.y + rr(0.2, 1),
        m.z + rr(-0.3, 0.3),
        rr(-0.4, 0.4),
        rr(0.2, 0.8),
        rr(-0.4, 0.4),
        rr(0.6, 1.2),
        0.5,
        0.7,
        0.05,
        0.05,
        0.07,
        0.7,
        { drag: 2 },
      )
  }
  fxEmbers(B.beacon.x, B.beacon.y, B.beacon.z, 26, 0.5)
  sfx('leak', B.gate.x, B.gate.z, 1)
  removeMonster(m)
}
export { slowMonster, hitMonster, burnMonster, poisonMonster } from './combat'
