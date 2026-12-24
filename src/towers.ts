import * as THREE from 'three'
import {
  C,
  HPI,
  PI,
  TAU,
  angDamp,
  angDiff,
  clamp,
  damp,
  dist2,
  easeOut,
  easeOutBack,
  lerp,
  mixC,
  mulC,
  rnd,
  rr,
  sat,
  smooth,
  swapRemove,
} from './util'
import {
  COL,
  L_CLOTH,
  L_MASON,
  L_METAL,
  L_PLAIN,
  L_ROCK,
  L_SLATE,
  L_THATCH,
  L_WOOD,
  Soup,
  gOct,
  soupRng,
} from './gfx'
import { R } from './post'
import { MAT, pathAt } from './terrain'
import { PROP, clothPanel } from './props'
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
import { KIT, SPEC, addDebris, rigHuman } from './rig'
import { burnMonster, hitMonster, poisonMonster, slowMonster, spawnFootman } from './monsters'
import { baseUpgradeCost, buildCost, runEffects, towerRange, upgradeCost } from './economy'
import { newRewards } from './rewards'
import { newJam } from './jam'
import { sfx } from './sfx'
import type {
  Archer,
  Arrow,
  BasicMesh,
  Emitter,
  Flame,
  Footman,
  GameState,
  Monster,
  Mounts,
  Pad,
  PathOut,
  RGB,
  RigEntity,
  Rng,
  Shell,
  SoupOpts,
  TowerDef,
  TowerPath,
  Idx,
  TowerPiece,
  TowerPieceMesh,
  Vec3,
  WorldMesh,
  XYZ,
} from './types'

export { baseUpgradeCost, upgradeCost }

export const G: GameState = {
  rewards: newRewards(),
  rewardMode: 'none',
  offer: [],
  pick: null,
  B: null!,
  t: 0,
  gold: 0,
  lives: 20,
  maxLives: 20,
  wave: 0,
  slain: 0,
  level: 0,
  run: 1,
  towers: [],
  mons: [],
  jam: newJam<Tower, Monster>(),
  men: [],
  arrows: [],
  shells: [],
  stuck: [],
  fields: [],
  hbars: [],
  phase: 'play',
  press: 1,
  bountyMul: 1,
  dmgMul: 1,
  waveKills: 0,
  waveLeaks: 0,
  leaks: 0,
  leakTypes: {},
  slowmo: 0,
  queue: [],
  next: null,
  waveT: 0,
  nextIn: 0,
  spawning: false,
  bossWave: false,
  bossAlive: false,
  k: 0,
  phaseT: 0,
  banner: null,
  started: false,
  timeScale: 1,
  trickle: 0,
  clearT: 0,
  paused: false,
  speed: 1,
  best: 0,
  seen: {},
}
export const TOWER: Record<string, TowerDef> = {
  archer: {
    name: 'Archer tower',
    short: 'Archers',
    icon: 'archer',
    cost: [70, 90, 140],
    range: [6.2, 6.8, 7.4],
    dmg: [9, 11, 14],
    rate: [0.85, 0.78, 0.7],
    n: [1, 2, 3],
    air: true,
    ground: true,
    light: [80, 105, 140],
    desc: ['Fast flaming arrows.', 'Can hit flyers.'],
  },
  bombard: {
    name: 'Bombard',
    short: 'Bombard',
    icon: 'bombard',
    cost: [120, 130, 190],
    range: [7.4, 8.0, 8.6],
    minRange: 2.3,
    dmg: [36, 60, 98],
    splash: [1.55, 1.8, 2.1],
    rate: [2.9, 2.7, 2.5],
    air: false,
    ground: true,
    light: [50, 62, 80],
    desc: ['Slow shells that burst.', 'Ground targets only.'],
  },
  spire: {
    name: 'Storm spire',
    short: 'Spire',
    icon: 'spire',
    cost: [110, 120, 180],
    range: [5.5, 6.0, 6.5],
    dmg: [17, 25, 35],
    jumps: [3, 4, 6],
    rate: [2.3, 2.1, 1.9],
    slow: [0.36, 0.42, 0.48],
    slowT: [1.3, 1.5, 1.7],
    air: true,
    ground: true,
    light: [16, 20, 26],
    desc: ['Chain lightning that slows.', 'Can hit flyers.'],
  },
  guard: {
    name: 'Guard post',
    short: 'Guards',
    icon: 'guard',
    cost: [80, 90, 150],
    range: [3.4, 3.7, 4.0],
    n: [2, 3, 3],
    hp: [62, 90, 135],
    dmg: [7, 10, 15],
    rate: [7, 6, 5],
    air: false,
    ground: true,
    light: [55, 70, 90],
    desc: ['Footmen who block', 'and duel on the road.'],
  },
}
export const TOWER_KINDS = ['archer', 'bombard', 'spire', 'guard']
export const TOWER_PATHS: Record<string, TowerPath[]> = {
  archer: [
    {
      key: 'crossbow',
      name: 'Crossbow tower',
      short: 'Crossbow',
      cost: 250,
      range: 10.2,
      dmg: 150,
      rate: 1.7,
      n: 1,
      pierce: 0.75,
      light: 95,
      desc: ['Long-range bolts that', 'punch through armor.'],
    },
    {
      key: 'venom',
      name: 'Venom archers',
      short: 'Venom',
      cost: 230,
      range: 7.6,
      dmg: 15,
      rate: 0.66,
      n: 3,
      poison: [14, 3],
      light: 140,
      desc: ['Poison arrows that keep', 'hurting for 3 seconds.'],
    },
  ],
  bombard: [
    {
      key: 'rocket',
      name: 'Rocket battery',
      short: 'Rockets',
      cost: 280,
      range: 12.0,
      minRange: 3.0,
      dmg: 105,
      splash: 1.5,
      rate: 4.2,
      salvo: 2,
      light: 90,
      desc: ['Rocket salvos at', 'very long range.'],
    },
    {
      key: 'cannon',
      name: 'Great cannon',
      short: 'Cannon',
      cost: 270,
      range: 8.4,
      minRange: 2.6,
      dmg: 180,
      splash: 3.0,
      rate: 3.5,
      stagger: [0.5, 0.9],
      light: 95,
      desc: ['Huge shells, a wide', 'blast that staggers.'],
    },
  ],
  spire: [
    {
      key: 'thunder',
      name: 'Thunder spire',
      short: 'Thunder',
      cost: 260,
      range: 6.9,
      dmg: 42,
      jumps: 8,
      rate: 1.9,
      slow: 0.5,
      slowT: 1.8,
      roots: [1.25, 15, 2.6],
      light: 32,
      desc: ['Longer chains that leave', 'live roots in the ground.'],
    },
    {
      key: 'plasma',
      name: 'Plasma spire',
      short: 'Plasma',
      cost: 280,
      range: 7.2,
      dmg: 40,
      beam: [40, 150, 2.4],
      jumps: 1,
      light: 34,
      desc: ['One beam that burns', 'hotter the longer it holds.'],
    },
  ],
  guard: [
    {
      key: 'knights',
      name: 'Knight hall',
      short: 'Knights',
      cost: 250,
      n: 3,
      hp: 340,
      dmg: 20,
      rate: 6,
      range: 4.2,
      hold: 3,
      light: 100,
      desc: ['Armored knights who', 'hold the road.'],
    },
    {
      key: 'assassins',
      name: 'Assassin den',
      short: 'Assassins',
      cost: 240,
      n: 3,
      hp: 160,
      dmg: 26,
      rate: 5,
      range: 4.6,
      dodge: 0.35,
      swift: true,
      light: 70,
      desc: ['Fast blades that catch', 'spiders and cut wraiths.'],
    },
  ],
}
export const PATH_DEF: Record<string, TowerDef> = {}
for (const kind of TOWER_KINDS)
  for (const p of TOWER_PATHS[kind]!) {
    const b = TOWER[kind]!,
      d = Object.assign({}, b, { base: b, path: p.key, name: p.name, short: p.short, desc: p.desc })
    for (const k in b)
      if (
        Array.isArray((b as Idx<TowerDef>)[k]) &&
        ((b as Idx<TowerDef>)[k] as number[]).length === 3 &&
        typeof ((b as Idx<TowerDef>)[k] as number[])[0] === 'number'
      )
        (d as Idx<typeof d>)[k] = ((b as Idx<TowerDef>)[k] as number[]).concat([
          (p as Idx<TowerPath>)[k] !== undefined
            ? ((p as Idx<TowerPath>)[k] as number)
            : ((b as Idx<TowerDef>)[k] as number[])[2]!,
        ])
    for (const k in p)
      if (!(k in d) || (!Array.isArray((b as Idx<TowerDef>)[k]) && k !== 'cost'))
        (d as Idx<typeof d>)[k] = (p as Idx<TowerPath>)[k]
    d.cost = b.cost.concat([p.cost])
    PATH_DEF[p.key] = d
  }
type AddPiece = (id: string, order: number, fn: (S: Soup) => void) => void
type AddBrazier = (S: Soup, x: number, y: number, z: number, bs: number) => void
const corners: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]

function archerFrame(piece: AddPiece, lvl: number, bH: number, H: number, W: number) {
  const w = COL.wood,
    wd = COL.woodD,
    wl = COL.woodL,
    st = COL.stone,
    sdk = COL.stoneD,
    sl = COL.stoneL
  piece('base', 0, (S: Soup) => {
    if (lvl === 0) {
      S.box(1.6, 0.25, 1.6, 0, 0.125, 0, sdk, { l: L_MASON })
      for (const [a, b] of corners)
        S.box(0.3, 0.32, 0.3, a! * 0.66, 0.16, b! * 0.66, sl, { l: L_MASON })
    } else {
      S.box(1.8, 0.3, 1.8, 0, 0.15, 0, sdk, { l: L_MASON })
      S.cyl(1.02, bH - 0.3, 0, 0.3 + (bH - 0.3) / 2, 0, st, {
        n: 4,
        l: L_MASON,
        rt: 0.9,
        r: [0, PI / 4, 0],
      })
      S.box(1.42, 0.14, 1.42, 0, bH - 0.04, 0, sl, { l: L_MASON })
      S.box(0.3, 0.5, 0.06, 0, 0.56, 0.71, COL.black, { jit: 0 })
      if (lvl === 2) {
        for (const [a, b] of corners)
          for (let q = 0; q < 3; q++)
            S.box(
              0.22,
              0.2,
              0.22,
              a! * (0.7 - q * 0.025),
              0.5 + q * 0.5,
              b! * (0.7 - q * 0.025),
              sl,
              { l: L_MASON },
            )
        for (const sg of [-1, 1]) S.box(0.06, 0.5, 0.12, sg * 0.7, 1.1, 0, COL.black, { jit: 0 })
      }
    }
  })
  piece('posts', 1, (S: Soup) => {
    for (const [a, b] of corners)
      S.seg([a! * 0.62, bH, b! * 0.62], [a! * (W - 0.1), H, b! * (W - 0.1)], 0.085, 0.075, wd, {
        l: L_WOOD,
      })
    const ym = (bH + H) / 2,
      r = lerp(0.62, W - 0.1, 0.5)
    for (let k = 0; k < 4; k++) {
      const [a, b] = corners[k]!,
        [c, d] = corners[(k + 1) % 4]!
      S.seg([a! * r, ym, b! * r], [c! * r, ym, d! * r], 0.05, 0.05, w, { l: L_WOOD, n: 4 })
    }
  })
  piece('brace', 2, (S: Soup) => {
    for (let k = 0; k < 4; k++) {
      const [a, b] = corners[k]!,
        [c, d] = corners[(k + 1) % 4]!
      S.seg(
        [a! * 0.62, bH + 0.1, b! * 0.62],
        [c! * (W - 0.12), H - 0.15, d! * (W - 0.12)],
        0.035,
        0.035,
        w,
        { l: L_WOOD, n: 4 },
      )
      S.seg(
        [c! * 0.62, bH + 0.1, d! * 0.62],
        [a! * (W - 0.12), H - 0.15, b! * (W - 0.12)],
        0.035,
        0.035,
        wl,
        { l: L_WOOD, n: 4 },
      )
    }
  })
}

function archerDeck(piece: AddPiece, lvl: number, H: number, W: number) {
  const w = COL.wood,
    wd = COL.woodD,
    wl = COL.woodL
  piece('deck', 3, (S: Soup) => {
    S.box(W * 2 + 0.16, 0.1, W * 2 + 0.16, 0, H + 0.05, 0, w, { l: L_WOOD })
    for (const sg of [-1, 1])
      S.box(W * 2 + 0.3, 0.09, 0.1, 0, H - 0.04, sg * (W - 0.1), wd, { l: L_WOOD })
    for (const sg of [-1, 1])
      S.box(0.1, 0.09, W * 2 + 0.3, sg * (W - 0.1), H - 0.04, 0, wd, { l: L_WOOD })
    if (lvl >= 1)
      for (const [a, b] of corners)
        S.seg(
          [a! * (W - 0.1), H - 0.55, b! * (W - 0.1)],
          [a! * (W + 0.06), H - 0.02, b! * (W + 0.06)],
          0.04,
          0.04,
          wd,
          { l: L_WOOD, n: 4 },
        )
  })
  piece('rail', 4, (S: Soup) => {
    const y0 = H + 0.1
    for (let k = 0; k < 4; k++) {
      const ang = k * HPI,
        cs = Math.cos(ang),
        sn = Math.sin(ang)
      for (let j = 0; j < 5; j++) {
        if (k === 2 && (j === 1 || j === 2)) continue
        const u = (j - 2) * W * 0.42,
          hh = j & 1 ? 0.34 : 0.5,
          x = u * cs + (W + 0.02) * sn,
          z = -u * sn + (W + 0.02) * cs
        S.box(W * 0.4, hh, 0.06, x, y0 + hh / 2, z, j & 1 ? w : wl, {
          l: L_WOOD,
          r: [0, ang, 0],
        })
      }
    }
    for (const [a, b] of corners)
      S.box(0.1, 0.66, 0.1, a! * (W + 0.02), y0 + 0.33, b! * (W + 0.02), wd, { l: L_WOOD })
    if (lvl >= 1)
      for (const u of lvl === 2 ? [-0.5, 0, 0.5] : [-0.35, 0.35]) {
        S.cyl(0.2, 0.04, u, y0 + 0.22, W + 0.08, lvl === 2 ? COL.ironL : COL.clothB, {
          n: 8,
          r: [HPI, 0, 0],
          l: lvl === 2 ? L_METAL : L_WOOD,
        })
        S.sph(0.05, u, y0 + 0.22, W + 0.11, COL.ironL, { l: L_METAL, w: 5, h: 3, smooth: false })
      }
    if (lvl === 2)
      for (const sg of [-1, 1])
        S.cyl(0.2, 0.04, sg * (W + 0.08), y0 + 0.22, 0.1, COL.clothR, {
          n: 8,
          r: [0, 0, HPI],
          l: L_WOOD,
        })
  })
  piece('ladder', 5, (S: Soup) => {
    for (const sg of [-1, 1])
      S.seg([sg * 0.17, 0, -W - 0.5], [sg * 0.17, H + 0.15, -W - 0.06], 0.035, 0.035, wd, {
        l: L_WOOD,
        n: 4,
      })
    for (let y = 0.3; y < H; y += 0.34) {
      const u = y / (H + 0.15)
      S.box(0.36, 0.04, 0.05, 0, y, lerp(-W - 0.5, -W - 0.06, u), wl, { l: L_WOOD })
    }
  })
}

function archerPath(
  piece: AddPiece,
  mounts: Mounts,
  path: string | null | undefined,
  H: number,
  W: number,
) {
  const iron = COL.iron,
    rng = soupRng
  const banners = (S: Soup, col: RGB, col2: RGB, rag: number) => {
    for (const sg of [-1, 1]) {
      const T = new Soup()
      clothPanel(T, {
        x0: -0.2,
        x1: 0.2,
        yTop: 0,
        len: 1.05,
        z: 0,
        col,
        col2,
        rng,
        nx: 2,
        ny: 4,
        rag,
        sway: 0.3,
      })
      S.merge(T, { p: [sg * 0.5, H - 0.08, W + 0.15], ao: null })
    }
  }
  if (path === 'crossbow') {
    piece('plates', 8, (S: Soup) => {
      for (let k = 0; k < 4; k++) {
        if (k === 2) continue
        const ang = k * HPI,
          cs = Math.cos(ang),
          sn = Math.sin(ang)
        for (const u of [-0.45, 0.45]) {
          const x = u * cs + (W + 0.1) * sn,
            z = -u * sn + (W + 0.1) * cs
          S.box(0.4, 0.38, 0.05, x, H + 0.32, z, iron, {
            l: L_METAL,
            r: [0, ang, 0],
            rough: 0.5,
          })
          S.sph(0.045, x + sn * 0.03, H + 0.32, z + cs * 0.03, COL.ironL, {
            l: L_METAL,
            w: 5,
            h: 3,
            smooth: false,
          })
        }
      }
      banners(S, COL.clothR, mulC(COL.gold, 0.6), 0.05)
    })
    mounts.archers = []
    mounts.ballista = [0.12, H + 0.1, 0.26]
    mounts.crew = [-0.42, H + 0.1, -0.38]
    mounts.flameSize = 0.5
  }
  if (path === 'venom') {
    const vx = 0.58,
      vz = -0.6
    piece('vat', 8, (S: Soup) => {
      for (let k = 0; k < 3; k++) {
        const a = (k * TAU) / 3
        S.seg(
          [vx + Math.cos(a) * 0.24, H + 0.1, vz + Math.sin(a) * 0.24],
          [vx + Math.cos(a) * 0.16, H + 0.3, vz + Math.sin(a) * 0.16],
          0.03,
          0.03,
          iron,
          { l: L_METAL, n: 4 },
        )
      }
      S.cyl(0.22, 0.24, vx, H + 0.38, vz, iron, { n: 8, l: L_METAL, rt: 0.82, rough: 0.55 })
      S.cyl(0.19, 0.03, vx, H + 0.5, vz, C(0x5adf3a), { n: 8, emis: 0.75, jit: 0 })
      banners(S, C(0x2f5a2a), C(0x16240f), 0.35)
      PROP.skull(S, 0, H + 0.74, W + 0.05, 0.09, 0)
    })
    mounts.flameCol = [0.42, 1, 0.3]
    mounts.vat = [vx, H + 0.55, vz]
  }
}

function archerBlueprint(
  piece: AddPiece,
  brazier: AddBrazier,
  mounts: Mounts,
  lvl: number,
  path: string | null | undefined,
) {
  const wd = COL.woodD,
    sdk = COL.stoneD,
    rng = soupRng
  const bH = [0.25, 1.0, 1.9][lvl]!,
    H = [2.0, 2.7, 3.35][lvl]!,
    W = [0.75, 0.85, 0.93][lvl]!,
    bs = [0.5, 0.62, 0.8][lvl]!
  archerFrame(piece, lvl, bH, H, W)
  archerDeck(piece, lvl, H, W)
  const bx = -W + 0.34,
    bz = -W + 0.36,
    by = H + 0.1 + (lvl === 2 ? 0.35 : 0)
  piece('brazier', 6, (S: Soup) => {
    if (lvl === 2) S.cyl(0.2, 0.38, bx, H + 0.29, bz, sdk, { n: 6, l: L_MASON })
    brazier(S, bx, by, bz, bs)
  })
  if (lvl >= 1)
    piece('flag', 7, (S: Soup) => {
      S.seg([W - 0.08, H + 0.1, -W + 0.08], [W - 0.08, H + 1.75, -W + 0.08], 0.035, 0.025, wd, {
        l: L_WOOD,
        n: 4,
      })
      const T = new Soup()
      clothPanel(T, {
        x0: 0,
        x1: 0.62,
        yTop: 0,
        len: 0.36,
        z: 0,
        col: COL.clothR,
        rng,
        nx: 3,
        ny: 2,
        rag: 0,
        sway: 1.2,
      })
      S.merge(T, { p: [W - 0.06, H + 1.7, -W + 0.08], ao: null })
    })
  mounts.flame = [bx, by + bs * 0.7, bz]
  mounts.flameSize = bs
  mounts.top = H + 1.7
  mounts.archers = [
    [[0.12, H + 0.1, 0.28]],
    [
      [-0.3, H + 0.1, 0.42],
      [0.42, H + 0.1, 0.1],
    ],
    [
      [-0.35, H + 0.1, 0.5],
      [0.5, H + 0.1, 0.3],
      [0.25, H + 0.1, -0.4],
    ],
  ][lvl]
  archerPath(piece, mounts, path, H, W)
}

function bombardDrum(piece: AddPiece, lvl: number, Rr: number, H: number) {
  const st = COL.stone,
    sdk = COL.stoneD,
    sl = COL.stoneL,
    iron = COL.iron,
    rng = soupRng
  piece('plinth', 0, (S: Soup) => {
    S.cyl(Rr + 0.22, 0.26, 0, 0.13, 0, sdk, { n: 10, l: L_MASON })
    if (lvl === 2) S.cyl(Rr + 0.12, 0.2, 0, 0.36, 0, st, { n: 10, l: L_MASON })
  })
  piece('drum', 1, (S: Soup) => {
    S.cyl(Rr, H, 0, H / 2, 0, st, { n: 10, l: L_MASON, rt: 0.93, jit: 0.03 })
    for (let c = 0; c < 2 + lvl; c++)
      S.cyl(
        Rr * (1 - (0.05 * (0.5 + c)) / (2 + lvl)) + 0.012,
        0.16,
        0,
        0.35 + (c * (H - 0.5)) / (1.5 + lvl),
        0,
        mixC(sdk, sl, rng()),
        { n: 10, l: L_MASON },
      )
    S.box(0.34, 0.55, 0.1, 0, 0.3, Rr * 0.97, COL.black, { jit: 0 })
  })
  if (lvl >= 1)
    piece('butt', 2, (S: Soup) => {
      for (let k = 0; k < 4; k++) {
        const a = k * HPI + PI / 4
        S.box(
          0.36,
          H * 0.8,
          0.5,
          Math.cos(a) * (Rr + 0.06),
          H * 0.36,
          Math.sin(a) * (Rr + 0.06),
          sdk,
          { l: L_MASON, r: [0, -a + HPI, 0] },
        )
        S.box(0.4, 0.12, 0.56, Math.cos(a) * (Rr + 0.06), H * 0.78, Math.sin(a) * (Rr + 0.06), sl, {
          l: L_MASON,
          r: [0, -a + HPI, 0],
        })
      }
    })
  if (lvl >= 1)
    piece('bands', 3, (S: Soup) => {
      for (const y of lvl === 2 ? [H * 0.45, H * 0.8] : [H * 0.65])
        S.cyl(Rr * 0.965 + 0.02, 0.07, 0, y, 0, iron, { n: 10, l: L_METAL, rough: 0.55 })
    })
}

function bombardBlueprint(
  piece: AddPiece,
  mounts: Mounts,
  lvl: number,
  path: string | null | undefined,
) {
  const w = COL.wood,
    sdk = COL.stoneD,
    sl = COL.stoneL,
    iron = COL.iron,
    rng = soupRng
  const Rr = [1.0, 1.08, 1.15][lvl]!,
    H = [1.1, 1.5, 1.9][lvl]!
  bombardDrum(piece, lvl, Rr, H)
  piece('deck', 4, (S: Soup) => {
    S.cyl(Rr * 0.93 + 0.14, 0.16, 0, H + 0.02, 0, sl, { n: 10, l: L_MASON })
    S.cyl(Rr * 0.8, 0.06, 0, H + 0.12, 0, w, { n: 10, l: L_WOOD })
  })
  piece('rim', 5, (S: Soup) => {
    for (let k = 0; k < 10; k++) {
      if (k % 5 === 0) continue
      const a = ((k + 0.5) / 10) * TAU + HPI
      S.box(
        0.46,
        0.34,
        0.22,
        Math.cos(a) * Rr * 0.96,
        H + 0.27,
        Math.sin(a) * Rr * 0.96,
        lvl === 2 && k & 1 ? iron : mixC(sdk, sl, rng()),
        { l: lvl === 2 && k & 1 ? L_METAL : L_MASON, r: [0, -a + HPI, 0] },
      )
    }
  })
  if (path === 'rocket')
    piece('ammo', 6, (S: Soup) => {
      for (const [x, z, a] of [
        [-0.5, -0.52, 0.2],
        [-0.3, -0.6, -0.1],
        [0.42, -0.55, 0.15],
      ]) {
        S.box(0.34, 0.12, 0.26, x!, H + 0.17, z!, w, { l: L_WOOD, r: [0, a!, 0] })
        for (let i = 0; i < 3; i++)
          S.cyl(0.045, 0.36, x! + (i - 1) * 0.1, H + 0.27, z!, COL.clothR, {
            n: 6,
            r: [HPI, a!, 0],
            l: L_WOOD,
          })
      }
    })
  else
    piece('ammo', 6, (S: Soup) => {
      for (const [x, z] of [
        [-0.42, -0.5],
        [-0.24, -0.52],
        [-0.33, -0.36],
      ])
        S.sph(0.09, x!, H + 0.22, z!, mulC(iron, 0.8), { l: L_METAL, w: 6, h: 4, smooth: false })
      S.sph(0.09, -0.33, H + 0.36, -0.46, mulC(iron, 0.8), {
        l: L_METAL,
        w: 6,
        h: 4,
        smooth: false,
      })
      PROP.barrel(S, 0.45, H + 0.13, -0.5, 0.75, rng)
    })
  const lx = -Rr * 0.78,
    lz = 0.2,
    lh = H + 1.25 + lvl * 0.12
  piece('lantern', 7, (S: Soup) => {
    for (const sg of lvl === 2 ? [-1, 1] : [1]) {
      const x = lx * sg
      S.seg([x, H + 0.1, lz], [x, lh, lz], 0.04, 0.035, iron, { l: L_METAL, n: 4 })
      S.seg([x, lh, lz], [x - sg * -0.0, lh, lz + 0.32], 0.03, 0.03, iron, { l: L_METAL, n: 4 })
      S.box(0.2, 0.05, 0.2, x, lh - 0.08, lz + 0.32, iron, { l: L_METAL })
      S.box(0.16, 0.2, 0.16, x, lh - 0.22, lz + 0.32, COL.ember, { emis: 0.8, jit: 0 })
      S.box(0.2, 0.04, 0.2, x, lh - 0.34, lz + 0.32, iron, { l: L_METAL })
      for (const [a, b] of corners)
        S.box(0.025, 0.22, 0.025, x + a! * 0.09, lh - 0.22, lz + 0.32 + b! * 0.09, iron, {
          l: L_METAL,
        })
    }
  })
  mounts.flame = [lx, lh - 0.3, lz + 0.32]
  mounts.flameSize = 0.26 + lvl * 0.05
  mounts.flame2 = lvl === 2 ? [-lx, lh - 0.3, lz + 0.32] : null
  mounts.top = H + 1.6
  mounts.gun = [0, H + 0.15, 0.05]
  mounts.gunLen = [0.95, 1.12, 1.25][lvl]
  mounts.gunR = [0.15, 0.18, 0.215][lvl]
  if (path === 'rocket') mounts.launcher = true
  if (path === 'cannon') {
    piece('bastion', 8, (S: Soup) => {
      S.cyl(Rr + 0.36, 0.3, 0, 0.15, 0, sdk, { n: 10, l: L_MASON })
      for (let k = 0; k < 10; k++) {
        const a = ((k + 0.5) / 10) * TAU
        S.box(
          0.14,
          H * 0.72,
          0.12,
          Math.cos(a) * (Rr + 0.03),
          0.3 + H * 0.36,
          Math.sin(a) * (Rr + 0.03),
          iron,
          { l: L_METAL, r: [0, -a + HPI, 0], rough: 0.5 },
        )
      }
    })
    mounts.gunLen = 1.7
    mounts.gunR = 0.3
  }
}

function spirePath(
  piece: AddPiece,
  mounts: Mounts,
  path: string | null | undefined,
  H: number,
  cu: RGB,
) {
  const rng = soupRng
  const rr2 = (r: Rng, a: number, b: number) => a + (b - a) * r()
  if (path === 'thunder') {
    piece('roots', 8, (S: Soup) => {
      for (let k = 0; k < 8; k++) {
        let a = (k / 8) * TAU + rng() * 0.5,
          r = 0.62,
          y = 0.05,
          x0 = Math.cos(a) * r,
          z0 = Math.sin(a) * r
        for (let j = 0; j < 4; j++) {
          a += rr2(rng, -0.45, 0.45)
          r += rr2(rng, 0.22, 0.38)
          const x1 = Math.cos(a) * r,
            z1 = Math.sin(a) * r
          S.seg(
            [x0, y, z0],
            [x1, 0.02, z1],
            0.045 - j * 0.008,
            0.035 - j * 0.008,
            j ? COL.crystal : cu,
            { n: 4, emis: j ? 0.55 : 0, l: j ? undefined : L_METAL, jit: 0 },
          )
          if (j === 1) {
            const b = a + (rng() < 0.5 ? 0.7 : -0.7)
            S.seg(
              [x1, 0.02, z1],
              [x1 + Math.cos(b) * 0.3, 0.02, z1 + Math.sin(b) * 0.3],
              0.025,
              0.015,
              COL.crystal,
              { n: 3, emis: 0.55, jit: 0 },
            )
          }
          x0 = x1
          z0 = z1
          y = 0.02
        }
      }
      for (const u of [0.18, 0.46, 0.7])
        S.cyl(lerp(0.62, 0.32, u) + 0.05, 0.05, 0, 0.42 + u * (H - 0.42), 0, cu, {
          n: 4,
          l: L_METAL,
          r: [0, PI / 4, 0],
          rough: 0.4,
        })
    })
    mounts.roots = true
  }
  if (path === 'plasma') {
    piece('prongs', 8, (S: Soup) => {
      for (let k = 0; k < 4; k++) {
        const a = k * HPI,
          cs = Math.cos(a),
          sn = Math.sin(a)
        S.seg([cs * 0.42, H - 0.35, sn * 0.42], [cs * 0.66, H + 0.45, sn * 0.66], 0.055, 0.04, cu, {
          l: L_METAL,
          n: 4,
        })
        S.seg([cs * 0.66, H + 0.45, sn * 0.66], [cs * 0.42, H + 1.05, sn * 0.42], 0.04, 0.014, cu, {
          l: L_METAL,
          n: 4,
        })
        S.ico(0.06, cs * 0.42, H + 1.08, sn * 0.42, C(0xd890ff), { d: 0, emis: 0.85, jit: 0 })
      }
    })
    mounts.crystalS = 0.34
    mounts.plasma = true
    mounts.top = H + 1.4
  }
}

function spireBlueprint(
  piece: AddPiece,
  mounts: Mounts,
  lvl: number,
  path: string | null | undefined,
) {
  const H = [2.7, 3.4, 4.1][lvl]!,
    bas = COL.basalt,
    basL = COL.basaltL,
    cu = C(0x8a5a3a)
  piece('plinth', 0, (S: Soup) => {
    S.box(1.55, 0.22, 1.55, 0, 0.11, 0, basL, { l: L_ROCK })
    S.box(1.18, 0.2, 1.18, 0, 0.32, 0, bas, { l: L_ROCK })
    if (lvl >= 1)
      for (const [a, b] of corners)
        S.cone(0.16, 0.5, a! * 0.62, 0.5, b! * 0.62, basL, { n: 4, l: L_ROCK })
  })
  piece('shaft', 1, (S: Soup) => {
    S.cyl(0.62, H - 0.42, 0, 0.42 + (H - 0.42) / 2, 0, bas, {
      n: 4,
      l: L_ROCK,
      rt: 0.52,
      r: [0, PI / 4, 0],
      jit: 0.03,
    })
    for (let k = 0; k < 4; k++) {
      const a = k * HPI,
        n = 3 + lvl
      for (let j = 0; j < n; j++) {
        const u = (j + 0.7) / (n + 0.6),
          y = 0.42 + u * (H - 0.42),
          rr2 = lerp(0.62, 0.32, u) * 0.7072 + 0.012
        S.box(0.07, 0.2, 0.02, Math.sin(a) * rr2, y, Math.cos(a) * rr2, COL.crystal, {
          emis: 0.5,
          jit: 0,
          r: [-0.12, a, 0],
          ro: 'YXZ',
        })
      }
    }
  })
  if (lvl >= 1)
    piece('bands', 2, (S: Soup) => {
      for (const u of lvl === 2 ? [0.3, 0.58, 0.82] : [0.4, 0.75])
        S.cyl(lerp(0.62, 0.32, u) + 0.03, 0.09, 0, 0.42 + u * (H - 0.42), 0, cu, {
          n: 4,
          l: L_METAL,
          r: [0, PI / 4, 0],
          rough: 0.45,
        })
    })
  piece('claws', 3, (S: Soup) => {
    for (let k = 0; k < 4; k++) {
      const a = k * HPI + PI / 4,
        cs = Math.cos(a),
        sn = Math.sin(a)
      S.seg([cs * 0.22, H - 0.12, sn * 0.22], [cs * 0.46, H + 0.26, sn * 0.46], 0.06, 0.045, basL, {
        l: L_ROCK,
        n: 4,
      })
      S.seg(
        [cs * 0.46, H + 0.26, sn * 0.46],
        [cs * 0.26, H + 0.74, sn * 0.26],
        0.045,
        0.012,
        lvl ? cu : basL,
        { l: lvl ? L_METAL : L_ROCK, n: 4 },
      )
    }
    S.cyl(0.34, 0.12, 0, H - 0.02, 0, basL, { n: 4, l: L_ROCK, r: [0, PI / 4, 0] })
  })
  mounts.crystal = [0, H + 0.42, 0]
  mounts.crystalS = [0.2, 0.24, 0.29][lvl]
  mounts.shards = [0, 2, 4][lvl]
  mounts.rings = lvl === 2
  mounts.top = H + 1.2
  mounts.flame = null
  mounts.lightAt = [0, H + 0.45, 0]
  spirePath(piece, mounts, path, H, cu)
}

function guardHouse(piece: AddPiece, lvl: number, W: number, D: number, wh: number) {
  const wd = COL.woodD,
    st = COL.stone,
    sdk = COL.stoneD
  const stoneWalls = lvl === 2
  piece('floor', 0, (S: Soup) => {
    S.box(W + 0.5, 0.16, D + 0.7, 0, 0.08, 0.1, sdk, { l: L_MASON })
    S.box(0.7, 0.1, 0.4, 0, 0.05, D / 2 + 0.55, st, { l: L_MASON })
  })
  piece('walls', 1, (S: Soup) => {
    const wc = stoneWalls ? st : C(0x8f8468),
      wlay = stoneWalls ? L_MASON : L_PLAIN
    if (lvl === 1) S.box(W + 0.04, 0.5, D + 0.04, 0, 0.41, 0, st, { l: L_MASON })
    S.box(W, wh, D, 0, 0.16 + wh / 2, 0, wc, { l: wlay, jit: 0.03 })
    if (!stoneWalls) {
      for (const [a, b] of corners)
        S.box(0.12, wh + 0.04, 0.12, (a! * W) / 2, 0.16 + wh / 2, (b! * D) / 2, wd, {
          l: L_WOOD,
        })
      for (const sg of [-1, 1]) {
        S.box(W, 0.1, 0.08, 0, 0.16 + wh * 0.55, (sg * D) / 2, wd, { l: L_WOOD })
        S.seg(
          [sg * W * 0.5, 0.2, D / 2 + 0.01],
          [sg * W * 0.22, 0.16 + wh, D / 2 + 0.01],
          0.04,
          0.04,
          wd,
          { l: L_WOOD, n: 4 },
        )
      }
      S.box(0.08, 0.1, D, W / 2, 0.16 + wh * 0.55, 0, wd, { l: L_WOOD })
      S.box(0.08, 0.1, D, -W / 2, 0.16 + wh * 0.55, 0, wd, { l: L_WOOD })
    }
    S.box(0.5, 0.82, 0.12, 0, 0.57, D / 2, COL.black, { jit: 0 })
    S.box(0.66, 0.1, 0.16, 0, 1.02, D / 2 + 0.02, wd, { l: L_WOOD })
    for (const sg of [-1, 1])
      S.box(0.09, 0.86, 0.16, sg * 0.29, 0.59, D / 2 + 0.02, wd, { l: L_WOOD })
    S.box(0.24, 0.24, 0.08, W * 0.32, 0.16 + wh * 0.62, D / 2 + 0.01, COL.black, { jit: 0 })
    S.box(0.08, 0.3, 0.3, W / 2 + 0.01, 0.16 + wh * 0.6, 0, COL.black, { jit: 0 })
  })
  piece('roof', 2, (S: Soup) => {
    const rl = lvl === 0 ? L_THATCH : L_SLATE,
      rc = lvl === 0 ? COL.thatch : COL.slate,
      y0 = 0.16 + wh,
      rh = [0.75, 0.85, 0.9][lvl],
      sl2 = Math.atan2(rh!, D / 2 + 0.2),
      len = Math.hypot(rh!, D / 2 + 0.2) + 0.12
    for (const sg of [-1, 1])
      S.box(W + 0.36, 0.09, len, 0, y0 + rh! / 2 - 0.02, sg * (D / 4 + 0.1), rc, {
        l: rl,
        r: [sg * sl2, 0, 0],
      })
    for (const sg of [-1, 1]) {
      const T: Vec3[] = [
        [(sg * W) / 2, y0, -D / 2],
        [(sg * W) / 2, y0, D / 2],
        [(sg * W) / 2, y0 + rh!, 0],
      ]
      const gc = stoneWalls ? st : C(0x8f8468)
      if (sg > 0) S.tri(T[0]!, T[2]!, T[1]!, gc, stoneWalls ? L_MASON : L_PLAIN, 0.95)
      else S.tri(T[0]!, T[1]!, T[2]!, gc, stoneWalls ? L_MASON : L_PLAIN, 0.95)
    }
    S.box(W + 0.44, 0.1, 0.14, 0, y0 + rh! + 0.02, 0, wd, { l: L_WOOD })
    S.box(0.26, 0.5, 0.26, -W * 0.3, y0 + rh! * 0.7 + 0.1, -D * 0.2, sdk, { l: L_MASON })
  })
}

function guardPath(
  piece: AddPiece,
  path: string | null | undefined,
  W: number,
  D: number,
  wh: number,
) {
  const wd = COL.woodD,
    rng = soupRng
  if (path === 'knights')
    piece('banners', 8, (S: Soup) => {
      for (const sg of [-1, 1]) {
        const x = sg * 0.55,
          z = D / 2 + 0.14
        S.seg([x, 0.16, z], [x, 2.35, z], 0.04, 0.03, wd, { l: L_WOOD, n: 4 })
        S.cone(0.05, 0.16, x, 2.43, z, COL.gold, { n: 4, l: L_METAL })
        S.seg([x - 0.22, 2.24, z + 0.03], [x + 0.22, 2.24, z + 0.03], 0.02, 0.02, wd, {
          l: L_WOOD,
          n: 3,
        })
        const T = new Soup()
        clothPanel(T, {
          x0: -0.21,
          x1: 0.21,
          yTop: 0,
          len: 0.95,
          z: 0,
          col: COL.clothR,
          col2: mulC(COL.gold, 0.6),
          rng,
          nx: 2,
          ny: 4,
          rag: 0,
          sway: 0.5,
        })
        S.merge(T, { p: [x, 2.22, z + 0.05], ao: null })
      }
    })
  if (path === 'assassins')
    piece('shade', 8, (S: Soup) => {
      const dk = C(0x2a2032)
      S.box(1.0, 0.06, 0.55, 0, 1.22, D / 2 + 0.22, dk, { l: L_CLOTH, r: [0.35, 0, 0] })
      for (const sg of [-1, 1])
        S.seg([sg * 0.48, 0.16, D / 2 + 0.46], [sg * 0.48, 1.12, D / 2 + 0.46], 0.03, 0.03, wd, {
          l: L_WOOD,
          n: 4,
        })
      const T = new Soup()
      clothPanel(T, {
        x0: -0.5,
        x1: 0.5,
        yTop: 0,
        len: 0.3,
        z: 0,
        col: dk,
        col2: C(0x4a3058),
        rng,
        nx: 5,
        ny: 2,
        rag: 0.5,
        sway: 0.2,
      })
      S.merge(T, { p: [0, 1.12, D / 2 + 0.48], ao: null })
      for (const sg of [-1, 1])
        S.box(0.16, 0.24, 0.04, sg * W * 0.32, 0.16 + wh * 0.62, D / 2 + 0.03, C(0x6a4a8a), {
          emis: 0.25,
          jit: 0,
        })
    })
}

function guardBlueprint(
  piece: AddPiece,
  brazier: AddBrazier,
  mounts: Mounts,
  lvl: number,
  path: string | null | undefined,
) {
  const w = COL.wood,
    wd = COL.woodD,
    wl = COL.woodL,
    st = COL.stone,
    sdk = COL.stoneD,
    sl = COL.stoneL,
    iron = COL.iron,
    rng = soupRng
  const W = [1.5, 1.7, 1.9][lvl]!,
    D = [1.3, 1.4, 1.5][lvl]!,
    wh = [1.05, 1.25, 1.5][lvl]!
  guardHouse(piece, lvl, W, D, wh)
  piece('rack', 3, (S: Soup) => {
    const x = -W / 2 - 0.28
    S.box(0.06, 0.7, 0.06, x, 0.5, -0.3, wd, { l: L_WOOD })
    S.box(0.06, 0.7, 0.06, x, 0.5, 0.3, wd, { l: L_WOOD })
    S.box(0.05, 0.05, 0.7, x, 0.78, 0, w, { l: L_WOOD })
    for (const z of [-0.2, 0, 0.2]) {
      S.seg([x + 0.06, 0.12, z], [x - 0.04, 1.5, z], 0.018, 0.018, wl, { l: L_WOOD, n: 4 })
      S.cone(0.035, 0.14, x - 0.045, 1.56, z, COL.steel, { n: 4, l: L_METAL })
    }
    if (lvl >= 1) {
      S.cyl(0.2, 0.04, W / 2 + 0.03, 0.75, -0.25, COL.clothB, {
        n: 8,
        r: [0, 0, HPI],
        l: L_WOOD,
      })
    }
  })
  if (lvl === 2)
    piece('turret', 4, (S: Soup) => {
      const x = W / 2 - 0.2,
        z = -D / 2 + 0.2,
        th = 2.7
      S.box(0.8, th, 0.8, x, th / 2 + 0.16, z, st, { l: L_MASON })
      S.box(0.94, 0.16, 0.94, x, th + 0.2, z, sl, { l: L_MASON })
      for (const [a, b] of corners)
        S.box(0.24, 0.26, 0.24, x + a! * 0.35, th + 0.4, z + b! * 0.35, mixC(sdk, sl, rng()), {
          l: L_MASON,
        })
      S.box(0.1, 0.4, 0.06, x, th * 0.7, z + 0.41, COL.black, { jit: 0 })
    })
  const fx = W / 2 + 0.12,
    fz = D / 2 + 0.5,
    bs = [0.34, 0.46, 0.6][lvl]!
  piece('fire', 5, (S: Soup) => {
    if (lvl === 0) {
      S.seg([fx, 0, fz], [fx, 1.05, fz], 0.04, 0.035, wd, { l: L_WOOD, n: 4 })
      S.cyl(0.07, 0.12, fx, 1.1, fz, iron, { n: 6, l: L_METAL, rt: 1.4 })
    } else brazier(S, fx, 0.08, fz, bs + 0.1)
  })
  guardPath(piece, path, W, D, wh)
  const flagC = path === 'assassins' ? C(0x2a2032) : path === 'knights' ? COL.clothR : COL.clothB
  piece('flag', 6, (S: Soup) => {
    const x = lvl === 2 ? W / 2 - 0.2 : -W / 2 + 0.1,
      z = lvl === 2 ? -D / 2 + 0.2 : -D / 2 + 0.1,
      y0 = lvl === 2 ? 3.1 : 0.2,
      y1 = lvl === 2 ? 4.5 : 2.9
    S.seg([x, y0, z], [x, y1, z], 0.04, 0.028, wd, { l: L_WOOD, n: 4 })
    const T = new Soup()
    clothPanel(T, {
      x0: 0,
      x1: 0.7,
      yTop: 0,
      len: 0.46,
      z: 0,
      col: flagC,
      col2: mulC(COL.gold, 0.6),
      rng,
      nx: 4,
      ny: 3,
      rag: 0.2,
      sway: 1.1,
    })
    S.merge(T, { p: [x + 0.03, y1 - 0.06, z], ao: null })
  })
  mounts.flame = lvl === 0 ? [fx, 1.2, fz] : [fx, 0.08 + (bs + 0.1) * 0.72, fz]
  mounts.flameSize = bs
  mounts.door = [0, 0, D / 2 + 0.45]
  mounts.top = lvl === 2 ? 3.4 : 2.2
}

function blueprint(kind: string, lvl4: number, path: string | null | undefined) {
  const lvl = Math.min(lvl4, 2),
    pieces: TowerPiece[] = [],
    mounts = {} as Mounts
  const piece: AddPiece = (id, order, fn) => {
    const S = new Soup()
    fn(S)
    if (!S.verts) return
    let minY = 1e9
    for (let i = 1; i < S.P.length; i += 3) minY = Math.min(minY, S.P[i]!)
    for (let i = 1; i < S.P.length; i += 3) S.P[i]! -= minY
    pieces.push({ id, order, y: minY, soup: S })
  }
  const brazier: AddBrazier = (S, x, y, z, bs) => {
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3 + 0.5
      S.seg(
        [x + Math.cos(a) * bs * 0.42, y, z + Math.sin(a) * bs * 0.42],
        [x + Math.cos(a) * bs * 0.2, y + bs * 0.5, z + Math.sin(a) * bs * 0.2],
        0.028,
        0.028,
        COL.iron,
        { l: L_METAL, n: 4 },
      )
    }
    S.cyl(bs * 0.3, bs * 0.22, x, y + bs * 0.56, z, COL.iron, {
      n: 8,
      l: L_METAL,
      rt: 1.5,
      rough: 0.6,
    })
    S.cyl(bs * 0.4, 0.04, x, y + bs * 0.68, z, COL.ember, { n: 8, emis: 0.55, jit: 0 })
  }
  if (kind === 'archer') archerBlueprint(piece, brazier, mounts, lvl, path)
  else if (kind === 'bombard') bombardBlueprint(piece, mounts, lvl, path)
  else if (kind === 'spire') spireBlueprint(piece, mounts, lvl, path)
  else guardBlueprint(piece, brazier, mounts, lvl, path)
  pieces.sort((a, b) => a.order - b.order)
  return { pieces, mounts }
}

function scaffoldGeo(w: number, h: number) {
  const S = new Soup(),
    c = mulC(COL.woodL, 0.9),
    c2 = COL.wood
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    S.seg([a! * w, 0, b! * w], [a! * w, h, b! * w], 0.04, 0.035, c, { l: L_WOOD, n: 4 })
  for (let y = 0.9; y < h; y += 1.05)
    for (let k = 0; k < 4; k++) {
      const q = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ],
        [a, b] = q[k]!,
        [cc, d] = q[(k + 1) % 4]!
      S.seg([a! * w, y, b! * w], [cc! * w, y, d! * w], 0.03, 0.03, c2, { l: L_WOOD, n: 4 })
      if (k & 1)
        S.seg([a! * w, y - 0.9, b! * w], [cc! * w, y, d! * w], 0.022, 0.022, c, { l: L_WOOD, n: 3 })
    }
  S.box(w * 1.2, 0.05, 0.34, 0, Math.min(h - 0.2, 1.95), w + 0.12, c2, { l: L_WOOD })
  S.box(0.34, 0.05, w * 1.2, -w - 0.12, Math.min(h - 0.25, 0.95), 0, c, { l: L_WOOD })
  return S.build()
}

let TOWER_STUN = false
/** Colors, rates per second and sizes of the effects on a stunned tower. */
interface StunFx {
  glow: [number, number, number]
  glowW: number
  glowH: number
  glowAlpha: number
  bolt: [number, number, number]
  boltRate: number
  boltWidth: number
  spark: [number, number, number]
  sparkRate: number
  sparkCount: number
  sparkSize: [number, number]
}
const STUN_FX: StunFx = {
  glow: [0.2, 0.5, 1.2],
  glowW: 4.2,
  glowH: 5.6,
  glowAlpha: 0.3,
  bolt: [0.5, 0.85, 1.5],
  boltRate: 5,
  boltWidth: 0.03,
  spark: [0.6, 1.1, 2.0],
  sparkRate: 18,
  sparkCount: 1,
  sparkSize: [0.05, 0.08],
}
const JAM_FX: StunFx = {
  glow: [2.2, 0.5, 0.02],
  glowW: 5,
  glowH: 6.4,
  glowAlpha: 0.8,
  bolt: [2.4, 0.55, 0.03],
  boltRate: 16,
  boltWidth: 0.06,
  spark: [3, 0.7, 0.04],
  sparkRate: 30,
  sparkCount: 3,
  sparkSize: [0.11, 0.17],
}
function findTarget(
  x: number,
  z: number,
  range: number,
  air: boolean,
  ground: boolean,
  minRange = 0,
  mode: number | string = 0,
  skip: Monster | null = null,
) {
  if (G.phase !== 'play' || TOWER_STUN) return null
  let best = null,
    bp = -1e9
  const r2 = range * range,
    m2 = minRange * minRange
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || !m.vis || m === skip) continue
    if (m.fly ? !air : !ground) continue
    const d = dist2(x, z, m.x, m.z)
    if (d > r2 || d < m2) continue
    const sc = mode === 'tough' ? m.hp * (1 + m.prog * 0.5) : m.prog + (m.fly ? 2 : 0)
    if (sc > bp) {
      bp = sc
      best = m
    }
  }
  return best
}
function inReach(t: Tower, m: Monster | null, range: number) {
  return m && !m.dead && m.hp > 0 && m.vis && dist2(t.x, t.z, m.x, m.z) < range * range
}
function aimPoint(m: Monster, dt: number, out: PathOut) {
  if (m.fly) {
    out.x = m.x + m.vx * dt
    out.y = m.y
    out.z = m.z + m.vz * dt
    return out
  }
  const B = G.B,
    adv = m.spdNow * dt,
    s2 = Math.min(B.L - 0.1, m.s + adv)
  pathAt(B, s2, out)
  out.x += -out.tz * m.lat
  out.z += out.tx * m.lat
  out.y += m.hitH
  return out
}

export const _tv = new THREE.Vector3(),
  _tq = new THREE.Quaternion(),
  _tm = new THREE.Matrix4(),
  _tz = new THREE.Vector3(0, 0, 1),
  _ts = new THREE.Vector3(1, 1, 1),
  _ap = { x: 0, y: 0, z: 0, tx: 0, tz: 0 }

export class Tower {
  declare pad: Pad
  declare kind: string
  declare idx: number
  declare lvl: number
  declare def: TowerDef
  declare x: number
  declare y: number
  declare z: number
  declare yaw: number
  declare cs: number
  declare sn: number
  declare spent: number
  declare state: string
  declare bt: number
  declare cool: number
  declare kills: number
  declare dealt: number
  declare alive: boolean
  declare recent: number
  declare group: THREE.Group
  declare pieces: TowerPieceMesh[]
  declare staticMesh: WorldMesh | null
  declare scaf: WorldMesh | null
  declare flame: Flame | null
  declare flame2: Flame | null
  declare archers: Archer[]
  declare men: Footman[]
  declare respawn: number
  declare em: Emitter
  declare gunYaw: number
  declare recoil: number
  declare charge: number
  declare spin: number
  declare appear: number
  declare path?: string
  declare mounts: Mounts
  declare bp: { pieces: TowerPiece[]; mounts: Mounts }
  declare tEnd: number
  declare barrel: WorldMesh | null
  declare shards: BasicMesh[] | null
  declare ringG: WorldMesh | null
  declare arm: WorldMesh | null
  declare crew: RigEntity | null
  declare ballista: WorldMesh | null
  declare loaded: WorldMesh
  declare pitch: number
  declare carriage: WorldMesh | null
  declare tubes: Vec3[]
  declare salvo: number
  declare salvoT: number
  declare tubeI: number
  declare cmat: THREE.MeshBasicMaterial
  declare crystal: THREE.Group | null
  declare core: BasicMesh
  declare heat: number
  declare beamT: Monster | null
  declare salvoTgt: Monster
  declare hum?: number
  declare stun?: number
  /** The stun is a jam, shown in ember. */
  declare jam?: boolean
  declare cueSeen?: number
  constructor(pad: Pad, kind: string, idx: number) {
    this.pad = pad
    this.kind = kind
    this.idx = idx
    this.lvl = 0
    this.def = TOWER[kind]!
    this.x = pad.x
    this.y = pad.y
    this.z = pad.z
    this.yaw = pad.face
    this.cs = Math.cos(this.yaw)
    this.sn = Math.sin(this.yaw)
    this.spent = buildCost(kind)
    this.state = 'build'
    this.bt = 0
    this.cool = rr(0.2, 0.8)
    this.kills = 0
    this.dealt = 0
    this.alive = true
    this.recent = 0
    this.group = new THREE.Group()
    this.group.position.set(this.x, this.y, this.z)
    this.group.rotation.y = this.yaw
    R.scene.add(this.group)
    this.pieces = []
    this.staticMesh = null
    this.scaf = null
    this.flame = null
    this.flame2 = null
    this.archers = []
    this.men = []
    this.respawn = 0
    this.em = {
      x: this.x,
      y: this.y + 3,
      z: this.z,
      r: 1,
      g: 0.56,
      b: 0.26,
      I: 0,
      range: 13,
      on: 0,
      alive: true,
      seed: rnd() * 50,
      spot: kind !== 'spire',
      dx: this.sn,
      dz: this.cs,
      fl: 1,
      _spot: 0,
    }
    LT.emitters[idx] = this.em
    pad.tower = this
    this.gunYaw = 0
    this.recoil = 0
    this.charge = 0
    this.spin = rnd() * 6
    this.appear = 0
    this.begin()
  }
  get range() {
    return towerRange(this.def, this.lvl)
  }
  w(l: number[], out: XYZ) {
    out.x = this.x + l[0]! * this.cs + l[2]! * this.sn
    out.y = this.y + l[1]!
    out.z = this.z - l[0]! * this.sn + l[2]! * this.cs
    return out
  }
  begin() {
    const bp = blueprint(this.kind, this.lvl, this.path)
    this.bp = bp
    this.mounts = bp.mounts
    this.bt = 0
    this.state = this.lvl ? 'upgrade' : 'build'
    this.clearModel(true)
    const n = bp.pieces.length,
      gap = Math.min(0.2, 1.45 / n)
    bp.pieces.forEach((p, i) => {
      const mesh = new THREE.Mesh(p.soup.build(), MAT.world)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.visible = false
      mesh.position.y = p.y + 2.4
      this.group.add(mesh)
      this.pieces.push({ mesh, y: p.y, t0: 0.32 + i * gap, landed: false, soup: p.soup })
    })
    this.tEnd = 0.32 + n * gap + 0.3
    this.scaf = new THREE.Mesh(scaffoldGeo(1.25, Math.min(4.4, bp.mounts.top + 0.3)), MAT.world)
    this.scaf.castShadow = true
    this.scaf.scale.set(1, 0.01, 1)
    this.group.add(this.scaf)
    fxDust(this.x, this.y + 0.1, this.z, 7, 1.0, { speed: 1.6 })
    sfx('hammer', this.x, this.z, 0.8, 0.3)
  }
  clearModel(keepLights: boolean) {
    for (const p of this.pieces) {
      this.group.remove(p.mesh)
      p.mesh.geometry.dispose()
    }
    this.pieces.length = 0
    for (const k of ['staticMesh', 'scaf', 'carriage', 'crystal', 'ballista'] as const)
      if (this[k]) {
        this.group.remove(this[k])
        this[k].traverse((o) => {
          if ((o as WorldMesh).geometry) (o as WorldMesh).geometry.dispose()
        })
        this[k] = null
      }
    this.barrel = null
    this.shards = null
    this.ringG = null
    this.arm = null
    this.crew = null
    removeFlame(this.flame)
    removeFlame(this.flame2)
    this.flame = this.flame2 = null
    this.em.on = keepLights ? this.em.on * 0.4 : 0
    this.archers.length = 0
  }
  finish() {
    const M = new Soup()
    for (const p of this.pieces) M.merge(p.soup, { p: [0, p.y, 0], ao: [0, 1.0, 0.72] })
    for (const p of this.pieces) {
      this.group.remove(p.mesh)
      p.mesh.geometry.dispose()
    }
    this.pieces.length = 0
    this.staticMesh = new THREE.Mesh(M.build(), MAT.world)
    this.staticMesh.castShadow = this.staticMesh.receiveShadow = true
    this.group.add(this.staticMesh)
    if (this.scaf) {
      this.group.remove(this.scaf)
      this.scaf.geometry.dispose()
      this.scaf = null
    }
    const mt = this.mounts,
      lvl = this.lvl,
      d = this.def
    if (mt.flame) {
      const p = this.w(mt.flame, {} as XYZ),
        fc = mt.flameCol || [1, 1, 1]
      this.flame = addFlame({
        x: p.x,
        y: p.y,
        z: p.z,
        size: mt.flameSize,
        on: 0,
        layers: mt.flameSize! > 0.7 ? 2 : 1,
        glow: 1,
        r: fc[0],
        g: fc[1],
        b: fc[2],
      })
      this.em.x = p.x
      this.em.y = p.y + 0.25
      this.em.z = p.z
      this.em.r = mt.flameCol ? 0.5 : 1
      this.em.g = mt.flameCol ? 1 : 0.56
      this.em.b = mt.flameCol ? 0.3 : 0.26
    }
    if (mt.flame2) {
      const p = this.w(mt.flame2, {} as XYZ)
      this.flame2 = addFlame({ x: p.x, y: p.y, z: p.z, size: mt.flameSize, on: 0 })
    }
    if (mt.lightAt) {
      const p = this.w(mt.lightAt, {} as XYZ)
      this.em.x = p.x
      this.em.y = p.y
      this.em.z = p.z
      this.em.r = mt.plasma ? 0.8 : 0.45
      this.em.g = mt.plasma ? 0.42 : 0.72
      this.em.b = 1
    }
    this.em.I = d.light[lvl]!
    this.em.range = this.kind === 'archer' ? 12 : 10.5
    if (this.kind === 'archer')
      mt.archers!.forEach((a, i) =>
        this.archers.push({
          l: a,
          yaw: this.yaw,
          draw: 0,
          cool: 0.4 + i * 0.3,
          e: {
            scale: 0.82,
            ph: 0,
            mv: 0,
            atk: -1,
            bow: true,
            draw: 0,
            pitch: 0,
            tint: [1, 0.9, 0.7],
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            flash: 0,
          },
        }),
      )
    if (mt.ballista) this.makeBallista()
    if (this.kind === 'bombard') this.makeGun()
    if (this.kind === 'spire') this.makeCrystal()
    if (this.kind === 'guard') {
      this.respawn = 0.2
    }
    this.state = 'active'
    this.appear = 0
    fxDust(this.x, this.y + 0.2, this.z, 10, 1.3, { speed: 2.2 })
    sfx('buildDone', this.x, this.z, 1)
    if (this.flame) fxEmbers(this.flame.x, this.flame.y, this.flame.z, 10, 0.2)
  }
  makeBallista() {
    const mt = this.mounts,
      S = new Soup(),
      wd = COL.woodD,
      iron = COL.iron
    S.cyl(0.2, 0.1, 0, 0.05, 0, iron, { n: 8, l: L_METAL })
    S.cyl(0.09, 0.38, 0, 0.24, 0, wd, { n: 6, l: L_WOOD })
    for (const sg of [-1, 1]) S.box(0.05, 0.2, 0.18, sg * 0.12, 0.45, 0, iron, { l: L_METAL })
    this.ballista = new THREE.Mesh(S.build(), MAT.world)
    this.ballista.castShadow = true
    this.ballista.position.set(mt.ballista![0]!, mt.ballista![1]!, mt.ballista![2]!)
    this.ballista.scale.setScalar(1.4)
    this.group.add(this.ballista)
    const A = new Soup()
    A.box(0.13, 0.12, 1.25, 0, 0, 0.12, COL.woodD, { l: L_WOOD })
    A.box(0.15, 0.05, 0.4, 0, -0.07, 0.55, COL.clothR, { l: L_WOOD })
    A.box(0.05, 0.03, 1.1, 0, 0.075, 0.18, wd, { l: L_WOOD })
    A.box(0.2, 0.16, 0.16, 0, -0.02, -0.42, iron, { l: L_METAL })
    for (const sg of [-1, 1])
      A.cyl(0.07, 0.05, sg * 0.13, -0.02, -0.42, wd, { n: 6, r: [0, 0, HPI], l: L_WOOD })
    for (const sg of [-1, 1]) {
      A.seg([0, 0.03, 0.66], [sg * 0.42, 0.04, 0.58], 0.055, 0.045, iron, { l: L_METAL, n: 4 })
      A.seg([sg * 0.42, 0.04, 0.58], [sg * 0.66, 0.05, 0.4], 0.045, 0.025, iron, {
        l: L_METAL,
        n: 4,
      })
      A.seg([sg * 0.66, 0.05, 0.4], [0, 0.09, -0.22], 0.008, 0.008, COL.bone, { n: 3, jit: 0 })
    }
    A.box(0.22, 0.2, 0.1, 0, 0, 0.66, iron, { l: L_METAL })
    this.arm = new THREE.Mesh(A.build(), MAT.world)
    this.arm.castShadow = true
    this.arm.position.set(0, 0.56, 0)
    this.ballista.add(this.arm)
    const L = new Soup()
    L.box(0.03, 0.03, 0.78, 0, 0, 0, COL.woodL, { jit: 0 })
    L.cone(0.05, 0.14, 0, 0, 0.44, COL.steel, { n: 4, r: [HPI, 0, 0], l: L_METAL, jit: 0 })
    for (const r of [0, HPI])
      L.box(0.1, 0.008, 0.14, 0, 0, -0.32, COL.clothR, { r: [0, 0, r], jit: 0 })
    this.loaded = new THREE.Mesh(L.build(), MAT.world)
    this.loaded.position.set(0, 0.12, 0.2)
    this.arm.add(this.loaded)
    this.gunYaw = this.yaw
    this.pitch = 0
    this.crew = {
      scale: 0.82,
      ph: 0,
      mv: 0,
      atk: -1,
      draw: 0,
      pitch: 0,
      tint: [1, 0.9, 0.7],
      x: 0,
      y: 0,
      z: 0,
      yaw: this.yaw,
      flash: 0,
      wScale: 0.8,
    }
  }
  makeGun() {
    const mt = this.mounts,
      L = mt.gunLen,
      r = mt.gunR,
      S = new Soup(),
      br = this.lvl >= 2 ? COL.iron : COL.bronze
    S.cyl(0.42, 0.12, 0, 0.06, 0, COL.woodD, { n: 8, l: L_WOOD })
    for (const sg of [-1, 1]) {
      S.box(0.09, 0.34, 0.62, sg * (r! + 0.07), 0.26, 0, COL.wood, { l: L_WOOD })
      S.cyl(0.17, 0.07, sg * (r! + 0.16), 0.17, -0.12, COL.woodD, {
        n: 8,
        r: [0, 0, HPI],
        l: L_WOOD,
      })
    }
    this.carriage = new THREE.Mesh(S.build(), MAT.world)
    this.carriage.castShadow = this.carriage.receiveShadow = true
    this.carriage.position.set(mt.gun![0]!, mt.gun![1]!, mt.gun![2]!)
    this.group.add(this.carriage)
    const Bq = new Soup(),
      o = (): SoupOpts => ({ n: 8, l: L_METAL, r: [HPI, 0, 0], rough: 0.42 })
    if (mt.launcher) {
      this.tubes = []
      Bq.box(0.62, 0.44, 0.1, 0, 0, -0.32, COL.iron, { l: L_METAL })
      Bq.box(0.62, 0.44, 0.1, 0, 0, 0.52, COL.iron, { l: L_METAL })
      for (const sg of [-1, 1]) Bq.box(0.05, 0.5, 0.95, sg * 0.32, 0, 0.1, COL.woodD, { l: L_WOOD })
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++) {
          const x = (i - 1) * 0.19,
            y = (j - 0.5) * 0.2
          Bq.cyl(0.075, 0.95, x, y, 0.1, COL.ironL, Object.assign(o(), { rt: 1 }))
          Bq.cyl(0.05, 0.02, x, y, 0.58, COL.black, Object.assign(o(), { jit: 0 }))
          Bq.cone(0.06, 0.1, x, y, 0.63, COL.clothR, { n: 6, r: [HPI, 0, 0], l: L_WOOD })
          this.tubes.push([x, y, 0.62])
        }
      Bq.box(0.3, 0.2, 0.2, 0, -0.3, -0.15, COL.woodD, { l: L_WOOD })
      this.barrel = new THREE.Mesh(Bq.build(), MAT.world)
      this.barrel.castShadow = this.barrel.receiveShadow = true
      this.barrel.position.set(0, 0.52, 0)
      this.barrel.rotation.x = -0.62
      this.carriage.add(this.barrel)
      this.gunYaw = this.yaw
      this.salvo = 0
      this.salvoT = 0
      this.tubeI = 0
      return
    }
    Bq.cyl(r!, L!, 0, 0, L! / 2 - 0.28, br, Object.assign(o(), { rt: 0.8 }))
    Bq.cyl(r! * 1.16, 0.12, 0, 0, L! - 0.3, br, o())
    Bq.cyl(r! * 0.62, 0.03, 0, 0, L! - 0.235, COL.black, Object.assign(o(), { jit: 0 }))
    for (const z of [-0.2, L! * 0.25, L! * 0.55])
      Bq.cyl(r! * 1.1 - z * 0.03, 0.07, 0, 0, z, mulC(br, 0.8), o())
    Bq.sph(r! * 0.9, 0, 0, -0.3, br, { l: L_METAL, w: 6, h: 4, smooth: false, rough: 0.42 })
    Bq.sph(r! * 0.32, 0, 0, -0.3 - r! * 0.9, mulC(br, 0.8), {
      l: L_METAL,
      w: 5,
      h: 3,
      smooth: false,
    })
    this.barrel = new THREE.Mesh(Bq.build(), MAT.world)
    this.barrel.castShadow = this.barrel.receiveShadow = true
    this.barrel.position.set(0, 0.4, 0)
    this.barrel.rotation.x = -0.42
    this.carriage.add(this.barrel)
    this.gunYaw = this.yaw
  }
  makeCrystal() {
    const mt = this.mounts,
      mk = (sx: number, sy: number) => {
        const S = new Soup()
        S.add(gOct(), {
          s: [sx, sy, sx],
          c: [1, 1, 1],
          jit: 0,
          cf: (v) => 0.55 + 0.45 * smooth(-sy, sy, v.y) + (v.x > 0 ? 0.12 : 0),
        })
        return S.build()
      }
    this.cmat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: new THREE.Color(0.3, 0.6, 1),
    })
    this.crystal = new THREE.Group()
    this.crystal.position.set(mt.crystal![0]!, mt.crystal![1]!, mt.crystal![2]!)
    const c = new THREE.Mesh(mk(mt.crystalS!, mt.crystalS! * 1.9), this.cmat)
    c.castShadow = true
    this.crystal.add(c)
    this.core = c
    this.shards = []
    for (let i = 0; i < mt.shards!; i++) {
      const s = new THREE.Mesh(mk(0.07, 0.16), this.cmat)
      this.crystal.add(s)
      this.shards.push(s)
    }
    if (mt.rings) {
      const S = new Soup()
      for (let k = 0; k < 7; k++) {
        if (k === 3) continue
        const a = (k / 7) * TAU
        S.box(0.5, 0.16, 0.2, Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0, COL.basaltL, {
          l: L_ROCK,
          r: [0, -a + HPI, 0],
        })
      }
      this.ringG = new THREE.Mesh(S.build(), MAT.world)
      this.ringG.castShadow = true
      this.ringG.position.y = -1.25
      this.crystal.add(this.ringG)
    }
    this.group.add(this.crystal)
  }
  upgrade(pi = 0) {
    if (this.lvl >= 3 || this.state !== 'active') return false
    const paid = upgradeCost(this, pi)
    this.lvl++
    if (this.lvl === 3) {
      const P = TOWER_PATHS[this.kind]![pi] || TOWER_PATHS[this.kind]![0]
      this.path = P!.key
      this.def = PATH_DEF[P!.key]!
      this.heat = 0
      this.beamT = null
    }
    this.spent += paid!
    for (const m of this.men) m.lvlUp = true
    this.begin()
    return true
  }
  sell() {
    this.alive = false
    this.em.alive = false
    this.em.on = 0
    LT.emitters[this.idx] = null
    this.pad.tower = null
    for (let i = 0; i < 14; i++) {
      _tm.compose(
        _tv.set(this.x + rr(-0.7, 0.7), this.y + rr(0.3, 2.4), this.z + rr(-0.7, 0.7)),
        _tq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize(),
        _ts.set(1, 1, 1),
      )
      addDebris(
        this.kind === 'archer' || this.kind === 'guard' ? KIT.plank : KIT.rubble,
        _tm,
        null,
        rr(-2, 2),
        rr(1, 4),
        rr(-2, 2),
        rr(3, 9),
        rr(2, 3.5),
      )
    }
    fxDust(this.x, this.y + 0.4, this.z, 16, 1.6, { speed: 2.6 })
    sfx('sell', this.x, this.z, 1)
    for (const m of this.men) m.leave = true
    this.clearModel(false)
    R.scene.remove(this.group)
  }
  tickStun(dt: number) {
    const fx = this.jam ? JAM_FX : STUN_FX
    this.stun! -= dt
    if (this.stun! <= 0) this.jam = false
    const k = Math.min(1, this.stun! * 2)
    const a = fx.glowAlpha * k
    FX.add.push(this.x, this.y + 1.7, this.z, fx.glowW, fx.glowH, 0, 0, ...fx.glow, a, 2, 0, 0, 0)
    if (rnd() < dt * fx.boltRate) {
      const a = rnd() * TAU,
        h = rr(0.6, 3)
      fxBolt(
        [this.x + Math.cos(a) * 0.8, this.y + h, this.z + Math.sin(a) * 0.8],
        [
          this.x + Math.cos(a + 1.2) * 0.8,
          this.y + h + rr(-0.5, 0.5),
          this.z + Math.sin(a + 1.2) * 0.8,
        ],
        0.12,
        fx.bolt,
        fx.boltWidth,
      )
    }
    if (rnd() < dt * fx.sparkRate) for (let i = 0; i < fx.sparkCount; i++) this.stunSpark(fx)
  }
  stunSpark(fx: StunFx) {
    fxPart(
      this.x + rr(-0.7, 0.7),
      this.y + rr(0.4, 3.2),
      this.z + rr(-0.7, 0.7),
      0,
      rr(-0.5, 0.1),
      0,
      rr(0.4, 0.9),
      rr(...fx.sparkSize),
      ...fx.spark,
      { drag: 0.5 },
    )
  }
  update(dt: number) {
    const d = this.def,
      lvl = this.lvl
    this.recent = Math.max(0, this.recent - dt * 0.25)
    if (this.state !== 'active') {
      // a jam runs out while the tower is being upgraded
      if (this.jam) this.tickStun(dt)
      this.bt += dt
      const bt = this.bt
      if (this.scaf)
        this.scaf.scale.y =
          bt < this.tEnd - 0.25
            ? easeOutBack(bt / 0.3)
            : Math.max(0.01, 1 - (bt - (this.tEnd - 0.25)) / 0.25)
      for (const p of this.pieces) {
        const u = (bt - p.t0) / 0.24
        if (u < 0) continue
        p.mesh.visible = true
        if (u < 1) p.mesh.position.y = p.y + (1 - u * u) * 2.2
        else {
          p.mesh.position.y = p.y
          const sq = clamp((u - 1) / 0.5, 0, 1)
          p.mesh.scale.y = 1 - 0.1 * Math.sin(sq * PI) * (1 - sq)
          if (!p.landed) {
            p.landed = true
            fxDust(this.x + rr(-0.5, 0.5), this.y + p.y + 0.1, this.z + rr(-0.5, 0.5), 3, 0.55, {
              speed: 1.2,
              a: 0.4,
            })
            sfx('hammer', this.x, this.z, 0.7, rnd())
          }
        }
      }
      this.em.on = damp(this.em.on, 0, 4, dt)
      if (bt >= this.tEnd) this.finish()
      return
    }
    this.appear = Math.min(1, this.appear + dt * 2.2)
    TOWER_STUN = this.stun! > 0
    if (TOWER_STUN) this.tickStun(dt)
    this.em.on = damp(this.em.on, TOWER_STUN ? 0.12 : 1, TOWER_STUN ? 8 : 3, dt)
    if (this.flame) this.flame.on = this.em.on
    if (this.flame2) this.flame2.on = this.em.on
    this.cool -= dt
    if (this.path === 'crossbow') this.updCrossbow(dt, d, lvl)
    else if (this.kind === 'archer') this.updArcher(dt, d, lvl)
    else if (this.kind === 'bombard') this.updBombard(dt, d, lvl)
    else if (this.path === 'plasma') this.updPlasma(dt, d, lvl)
    else if (this.kind === 'spire') this.updSpire(dt, d, lvl)
    else this.updGuard(dt, d, lvl)
    TOWER_STUN = false
  }
  venomTarget(a: Archer, range: number) {
    let best = null,
      bp = -1e9
    const r2 = range * range
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || !m.vis || dist2(this.x, this.z, m.x, m.z) > r2) continue
      let sc = m.prog + (m.fly ? 2 : 0) - (m.poisonT! > 1 ? 3 : 0)
      for (const o of this.archers) if (o !== a && o.tgt === m) sc -= 1.5
      if (sc > bp) {
        bp = sc
        best = m
      }
    }
    return best
  }
  updArcher(dt: number, d: TowerDef, lvl: number) {
    const tgt0 = findTarget(this.x, this.z, towerRange(d, lvl), true, true),
      venom = !!d.poison
    for (const a of this.archers) {
      const p = this.w(a.l, _ap),
        e = a.e
      e.x = p.x
      e.y = p.y - (1 - easeOut(this.appear)) * 0.5
      e.z = p.z
      e.scale = 0.82 * (0.3 + 0.7 * this.appear)
      a.cool -= dt
      let tgt = tgt0
      if (venom && tgt0) {
        if (!inReach(this, a.tgt!, towerRange(d, lvl)) || (a.cool < 0.4 && !a.lock)) {
          a.tgt = this.venomTarget(a, towerRange(d, lvl))
          a.lock = a.cool < 0.4
        }
        tgt = a.tgt || tgt0
      } else a.tgt = null
      if (tgt) {
        const T = clamp(Math.hypot(tgt.x - p.x, tgt.z - p.z) / 14, 0.22, 0.62),
          q = aimPoint(tgt, T, _ap2)
        a.yaw = angDamp(a.yaw, Math.atan2(q.x - p.x, q.z - p.z), 12, dt)
        e.pitch = clamp(
          Math.atan2(q.y - (p.y + 1), Math.hypot(q.x - p.x, q.z - p.z)) * 0.7 + 0.2,
          -0.5,
          0.6,
        )
        a.draw = a.cool < 0.34 ? Math.min(1, a.draw + dt * 3.6) : Math.max(0, a.draw - dt * 6)
        if (a.cool <= 0 && a.draw > 0.95) {
          a.cool = (d.rate[lvl]! * rr(0.9, 1.12)) / runEffects().speed
          a.draw = 0
          shootArrow(
            p.x + Math.sin(a.yaw) * 0.3,
            p.y + 1.0,
            p.z + Math.cos(a.yaw) * 0.3,
            tgt,
            d.dmg[lvl]!,
            this,
            venom ? { poison: d.poison } : null,
          )
          sfx('bow', p.x, p.z, 0.6, rnd())
          a.lock = false
        }
      } else {
        a.draw = Math.max(0, a.draw - dt * 3)
        a.yaw = angDamp(a.yaw, this.yaw + Math.sin(G.t * 0.5 + a.l[0]! * 3) * 0.5, 2, dt)
        e.pitch = damp(e.pitch!, 0, 4, dt)
        if (a.cool < 0.3) a.cool = 0.3
      }
      e.yaw = a.yaw
      e.draw = a.draw
      rigHuman(KIT.foot, SPEC.foot!, e)
    }
    if (venom && this.mounts.vat && rnd() < dt * 6) {
      const v = this.w(this.mounts.vat, _ap)
      fxPart(
        v.x + rr(-0.12, 0.12),
        v.y,
        v.z + rr(-0.12, 0.12),
        rr(-0.05, 0.05),
        rr(0.3, 0.7),
        rr(-0.05, 0.05),
        rr(0.5, 1),
        rr(0.04, 0.07),
        0.5,
        2.2,
        0.4,
        { drag: 1, wob: 1, rise: 0.2 },
      )
    }
  }
  updCrossbow(dt: number, d: TowerDef, lvl: number) {
    const tgt = findTarget(this.x, this.z, towerRange(d, lvl), true, true, 0, 'tough'),
      mt = this.mounts,
      rate = d.rate[lvl]! / runEffects().speed
    this.recoil = Math.max(0, this.recoil - dt * 2.4)
    const b = this.w(mt.ballista!, {} as XYZ)
    b.y += 0.56 * 1.4
    if (tgt) {
      const dist = Math.hypot(tgt.x - b.x, tgt.z - b.z),
        T = clamp(dist / 26, 0.1, 0.42),
        q = aimPoint(tgt, T, _ap2)
      const want = Math.atan2(q.x - b.x, q.z - b.z)
      this.gunYaw = angDamp(this.gunYaw, want, 6, dt)
      this.pitch = damp(this.pitch, clamp(Math.atan2(q.y - b.y, dist), -0.55, 0.35), 8, dt)
      if (Math.abs(angDiff(this.gunYaw, want)) < 0.08 && this.cool <= 0) {
        this.cool = rate! * rr(0.96, 1.05)
        this.recoil = 1
        this.ballista!.updateMatrixWorld(true)
        const tip = _tv.set(0, 0.12, 0.7).applyMatrix4(this.arm!.matrixWorld)
        shootArrow(tip.x, tip.y, tip.z, tgt, d.dmg[lvl]!, this, { bolt: true, pierce: d.pierce })
        sfx('crossbow', this.x, this.z, 0.9, rnd())
        fxSmoke(
          tip.x,
          tip.y,
          tip.z,
          rr(-0.2, 0.2),
          rr(0.1, 0.4),
          rr(-0.2, 0.2),
          0.6,
          0.16,
          0.3,
          0.35,
          0.32,
          0.3,
          0.35,
          { drag: 2 },
        )
      }
    } else {
      this.gunYaw = angDamp(this.gunYaw, this.yaw + Math.sin(G.t * 0.35 + this.idx) * 0.8, 1.4, dt)
      this.pitch = damp(this.pitch, 0, 2, dt)
      if (this.cool < 0.4) this.cool = 0.4
    }
    this.ballista!.rotation.y = this.gunYaw - this.yaw
    this.arm!.rotation.x = -this.pitch
    this.arm!.position.z = -0.14 * this.recoil * this.recoil
    this.loaded.visible = this.cool < rate! * 0.55
    const e = this.crew,
      c = this.w(mt.crew!, _ap)
    e!.x = c.x
    e!.y = c.y - (1 - easeOut(this.appear)) * 0.5
    e!.z = c.z
    e!.scale = 0.82 * (0.3 + 0.7 * this.appear)
    const winding = this.cool > rate! * 0.55 && this.cool < rate! * 0.95
    e!.yaw = angDamp(e!.yaw, Math.atan2(b.x - c.x, b.z - c.z), 8, dt)
    e!.atk = winding ? ((G.t * 2.2) % 1) * 0.5 : -1
    e!.mv = 0
    e!.weapon = null
    rigHuman(KIT.foot, SPEC.foot!, e!)
  }
  updBombard(dt: number, d: TowerDef, lvl: number) {
    if (this.mounts.launcher) return this.updRockets(dt, d, lvl)
    const tgt = findTarget(this.x, this.z, towerRange(d, lvl), false, true, d.minRange),
      big = this.path === 'cannon'
    this.recoil = Math.max(0, this.recoil - dt * 1.6)
    let aligned = false
    if (tgt) {
      const dist = Math.hypot(tgt.x - this.x, tgt.z - this.z),
        T = clamp(dist / 7.2, 0.75, 1.45),
        q = aimPoint(tgt, T, _ap2)
      const want = Math.atan2(q.x - this.x, q.z - this.z)
      this.gunYaw = angDamp(this.gunYaw, want, 5, dt)
      aligned = Math.abs(angDiff(this.gunYaw, want)) < 0.12
      if (aligned && this.cool <= 0) {
        this.cool = (d.rate[lvl]! * rr(0.95, 1.08)) / runEffects().speed
        this.recoil = 1
        this.carriage!.updateMatrixWorld(true)
        const mz = _tv.set(0, 0, this.mounts.gunLen! - 0.2).applyMatrix4(this.barrel!.matrixWorld)
        const gy = G.B.heightAt(q.x, q.z)
        G.shells.push({
          x0: mz.x,
          y0: mz.y,
          z0: mz.z,
          tx: q.x,
          ty: Math.max(gy, q.y - tgt.hitH) + 0.05,
          tz: q.z,
          t: 0,
          T,
          dmg: d.dmg[lvl]!,
          splash: d.splash![lvl]!,
          tower: this,
          x: mz.x,
          y: mz.y,
          z: mz.z,
          sm: 0,
          arc: 1.5 + dist * 0.2,
          big,
          stagger: d.stagger || null,
        })
        const dx = Math.sin(this.gunYaw),
          dz = Math.cos(this.gunYaw)
        lightFlash(mz.x, mz.y + 0.2, mz.z, 0xffc880, 420, 0.16, 15)
        fxTimed(5, mz.x + dx * 0.2, mz.y + 0.1, mz.z + dz * 0.2, 1.9, 1.9, 4, 3, 1.6, 1, 0.1)
        fxTimed(3, mz.x + dx * 0.3, mz.y + 0.12, mz.z + dz * 0.3, 0.9, 0.9, 4, 3.2, 2.2, 1, 0.2, {
          grow: 0.8,
        })
        for (let i = 0; i < 6; i++)
          fxSmoke(
            mz.x + dx * 0.3,
            mz.y + 0.1,
            mz.z + dz * 0.3,
            dx * rr(1, 3.4) + rr(-0.5, 0.5),
            rr(0.3, 1.2),
            dz * rr(1, 3.4) + rr(-0.5, 0.5),
            rr(1.2, 2.4),
            rr(0.35, 0.6),
            0.9,
            0.3,
            0.29,
            0.28,
            0.5,
            { drag: 2.2, rise: 0.2 },
          )
        fxSparks(mz.x + dx * 0.2, mz.y, mz.z + dz * 0.2, 8, 5, 3, 1.8, 0.6, { lo: 0, hi: 0.6 })
        sfx('cannon', this.x, this.z, 1, big ? 1 : lvl / 2)
        FX.shake = Math.min(1, FX.shake + (big ? 0.3 : 0.12))
        if (big) {
          lightFlash(mz.x, mz.y + 0.2, mz.z, 0xffb060, 700, 0.2, 18)
          for (let i = 0; i < 5; i++)
            fxSmoke(
              mz.x,
              mz.y,
              mz.z,
              rr(-1.5, 1.5),
              rr(0.1, 0.6),
              rr(-1.5, 1.5),
              rr(1.5, 2.6),
              rr(0.5, 0.8),
              1.3,
              0.3,
              0.29,
              0.28,
              0.45,
              { drag: 2 },
            )
        }
      }
    } else
      this.gunYaw = angDamp(this.gunYaw, this.yaw + Math.sin(G.t * 0.3 + this.idx) * 0.7, 1.2, dt)
    this.carriage!.rotation.y = this.gunYaw - this.yaw
    const k = this.recoil
    this.barrel!.position.z = -(big ? 0.42 : 0.3) * k * k
    this.barrel!.rotation.x = -0.42 - 0.1 * k * k
    if (this.cool > 0 && this.cool < 1.2 && rnd() < dt * 5) {
      this.carriage!.updateMatrixWorld(true)
      const mz = _tv.set(0, 0, this.mounts.gunLen! - 0.2).applyMatrix4(this.barrel!.matrixWorld)
      fxSmoke(
        mz.x,
        mz.y,
        mz.z,
        rr(-0.1, 0.1),
        rr(0.3, 0.6),
        rr(-0.1, 0.1),
        1.2,
        0.18,
        0.35,
        0.3,
        0.3,
        0.3,
        0.22,
        { drag: 1 },
      )
    }
  }
  updRockets(dt: number, d: TowerDef, lvl: number) {
    const tgt = findTarget(this.x, this.z, towerRange(d, lvl), false, true, d.minRange)
    this.recoil = Math.max(0, this.recoil - dt * 3)
    if (tgt) {
      const q = aimPoint(tgt, 1, _ap2),
        want = Math.atan2(q.x - this.x, q.z - this.z)
      this.gunYaw = angDamp(this.gunYaw, want, 4, dt)
      if (Math.abs(angDiff(this.gunYaw, want)) < 0.15 && this.cool <= 0 && !this.salvo) {
        this.cool = (d.rate[lvl]! * rr(0.95, 1.06)) / runEffects().speed
        this.salvo = d.salvo!
        this.salvoT = 0
        this.salvoTgt = tgt
      }
    } else
      this.gunYaw = angDamp(this.gunYaw, this.yaw + Math.sin(G.t * 0.3 + this.idx) * 0.7, 1.2, dt)
    if (this.salvo > 0 && G.phase === 'play' && !TOWER_STUN) {
      this.salvoT -= dt
      if (this.salvoT <= 0) {
        const first = this.salvo === d.salvo,
          m0 = inReach(this, this.salvoTgt, towerRange(d, lvl) + 1) ? this.salvoTgt : tgt
        const m = first
          ? m0
          : findTarget(this.x, this.z, towerRange(d, lvl), false, true, d.minRange, 0, m0) || m0
        if (m) {
          this.salvo--
          this.salvoT = 0.22
          this.recoil = 1
          this.carriage!.updateMatrixWorld(true)
          const tb = this.tubes[this.tubeI++ % this.tubes.length],
            mz = _tv.set(tb![0], tb![1], tb![2]).applyMatrix4(this.barrel!.matrixWorld)
          const dx = Math.sin(this.gunYaw),
            dz = Math.cos(this.gunYaw)
          G.shells.push({
            rocket: true,
            x: mz.x,
            y: mz.y,
            z: mz.z,
            vx: dx * 3,
            vy: 4.5,
            vz: dz * 3,
            sp: 5,
            m,
            tx: m.x,
            ty: m.y,
            tz: m.z,
            t: 0,
            dmg: d.dmg[lvl]!,
            splash: d.splash![lvl]!,
            tower: this,
            sm: 0,
            wob: rnd() * 9,
          })
          lightFlash(mz.x, mz.y, mz.z, 0xffb070, 260, 0.12, 12)
          fxTimed(5, mz.x, mz.y, mz.z, 1.3, 1.3, 4, 2.6, 1.2, 1, 0.1)
          for (let i = 0; i < 5; i++)
            fxSmoke(
              mz.x - dx * 0.3,
              mz.y - 0.2,
              mz.z - dz * 0.3,
              -dx * rr(0.5, 2) + rr(-0.6, 0.6),
              rr(-0.2, 0.6),
              -dz * rr(0.5, 2) + rr(-0.6, 0.6),
              rr(1, 2),
              rr(0.3, 0.5),
              0.9,
              0.32,
              0.3,
              0.29,
              0.45,
              { drag: 2, rise: 0.2 },
            )
          sfx('rocket', this.x, this.z, 0.9, rnd())
        } else this.salvo = 0
      }
    }
    this.carriage!.rotation.y = this.gunYaw - this.yaw
    this.barrel!.rotation.x = -0.62 - 0.06 * this.recoil
  }
  spinCrystal(dt: number, c: number, rate: number) {
    this.spin += dt * (0.8 + c * rate)
    this.core.rotation.y = this.spin
    this.core.position.y = Math.sin(G.t * 1.6 + this.idx) * 0.05
    this.shards!.forEach((s, i) => {
      const a = this.spin * 0.7 + (i * TAU) / this.shards!.length
      s.position.set(Math.cos(a) * 0.58, Math.sin(a * 1.3) * 0.14 - 0.05, Math.sin(a) * 0.58)
      s.rotation.y = -a * 2
    })
    if (this.ringG) this.ringG.rotation.y = -this.spin * 0.25
  }
  updSpire(dt: number, d: TowerDef, lvl: number) {
    const tgt = findTarget(this.x, this.z, towerRange(d, lvl), true, true)
    const was = this.charge
    this.charge = tgt
      ? Math.min(1, this.charge + dt / (d.rate[lvl]! / runEffects().speed))
      : Math.max(0, this.charge - dt * 0.25)
    if (was < 0.68 && this.charge >= 0.68 && tgt) sfx('charge', this.x, this.z, 0.5)
    const c = this.charge,
      pulse = 0.85 + 0.15 * Math.sin(G.t * (6 + c * 20))
    this.spinCrystal(dt, c, 5)
    const k = (0.9 + 4.5 * c * c) * pulse * this.appear
    this.cmat.color.setRGB(0.28 * k, 0.62 * k, 1.15 * k)
    this.em.I = (d.light[lvl]! + 70 * c * c) * pulse
    const cp = this.w(this.mounts.crystal!, _ap)
    FX.add.push(
      cp.x,
      cp.y,
      cp.z,
      1.5 + c,
      1.5 + c,
      0,
      0,
      0.25,
      0.55,
      1.0,
      (0.1 + 0.22 * c) * pulse,
      2,
      0,
      0,
      0,
    )
    if (c > 0.5 && rnd() < dt * 14 * c) {
      const a = rnd() * TAU
      fxBolt(
        [cp.x, cp.y, cp.z],
        [cp.x + Math.cos(a) * 0.7, cp.y + rr(-0.5, 0.5), cp.z + Math.sin(a) * 0.7],
        0.1,
        [0.45, 0.7, 1.4],
        0.035,
      )
    }
    if (c >= 1 && tgt) {
      this.charge = 0
      let from: Vec3 = [cp.x, cp.y, cp.z],
        cur = tgt,
        dmg = d.dmg[lvl]
      const hit: Monster[] = []
      for (let j = 0; j < d.jumps![lvl]! && cur; j++) {
        hit.push(cur)
        const to: Vec3 = [cur.x, cur.y + cur.hitH, cur.z]
        fxBolt(from, to, 0.26 - j * 0.015, [0.5, 0.78, 1.6], 0.1 - j * 0.008)
        fxSparks(to[0]!, to[1]!, to[2]!, 5, 3.5, 1.2, 2, 4, { grav: 3, size: 0.06 })
        fxTimed(2, to[0]!, to[1]!, to[2]!, 1.6, 1.6, 0.5, 0.9, 2, 0.7, 0.16)
        const cx = cur.x,
          cz = cur.z
        slowMonster(cur, d.slow![lvl]!, d.slowT![lvl]!)
        hitMonster(cur, dmg!, 'bolt', 0, 0, this)
        if (d.roots && j < 4 && !cur.fly) addField(cx, cz, d.roots, this)
        dmg! *= 0.86
        from = to
        let nb = null,
          nd = (d.roots ? 3.4 : 3.0) ** 2
        for (const m of G.mons) {
          if (m.dead || m.hp <= 0 || !m.vis || hit.includes(m)) continue
          const dd = dist2(cx, cz, m.x, m.z)
          if (dd < nd) {
            nd = dd
            nb = m
          }
        }
        cur = nb!
      }
      lightFlash(tgt.x, tgt.y + 1.2, tgt.z, 0x9fd0ff, 520, 0.22, 16)
      lightFlash(cp.x, cp.y, cp.z, 0x9fd0ff, 300, 0.18, 12)
      sfx('zap', this.x, this.z, 1, lvl / 2)
      FX.shake = Math.min(1, FX.shake + 0.08)
    }
  }
  updPlasma(dt: number, d: TowerDef, lvl: number) {
    const range = towerRange(d, lvl),
      B = d.beam
    let t = this.beamT
    if (G.phase !== 'play' || TOWER_STUN || !inReach(this, t, range!)) t = null
    if (!t) {
      t = findTarget(this.x, this.z, range!, true, true)
      if (t) this.heat *= 0.4
    }
    this.beamT = t
    this.heat = t ? Math.min(1, this.heat + dt / B![2]) : Math.max(0, this.heat - dt * 0.8)
    const c = t ? 0.35 + 0.65 * this.heat : this.heat * 0.3,
      pulse = 0.85 + 0.15 * Math.sin(G.t * (8 + c * 24))
    this.spinCrystal(dt, c, 6)
    const k = (1 + 4 * c * c) * pulse * this.appear
    this.cmat.color.setRGB(0.85 * k, 0.36 * k, 1.2 * k)
    this.em.I = (d.light[lvl]! + 140 * c * c) * pulse
    const cp = this.w(this.mounts.crystal!, _ap)
    FX.add.push(
      cp.x,
      cp.y,
      cp.z,
      1.6 + c,
      1.6 + c,
      0,
      0,
      0.8,
      0.3,
      1.1,
      (0.12 + 0.25 * c) * pulse,
      2,
      0,
      0,
      0,
    )
    if (!t) return
    const hx = t.x,
      hy = t.y + (t.fly ? 0 : t.hitH),
      hz = t.z,
      wd = 0.05 + 0.09 * this.heat
    burnMonster(t, lerp(B![0], B![1], this.heat) * dt * runEffects().speed, this, 'plasma')
    const SG = FX.segs,
      jx = rr(-0.04, 0.04),
      jy = rr(-0.04, 0.04)
    SG.push(cp.x, cp.y, cp.z, wd, hx + jx, hy + jy, hz, wd * 0.8, 4.2, 2.2, 5.2, 1)
    SG.push(cp.x, cp.y, cp.z, wd * 3.6, hx, hy, hz, wd * 3, 1.1, 0.35, 1.6, 0.5)
    FX.add.push(
      hx,
      hy,
      hz,
      0.7 + this.heat,
      0.7 + this.heat,
      0,
      0,
      2.6,
      1.2,
      3.2,
      0.9 * pulse,
      0,
      0,
      0,
      0,
    )
    FX.add.push(hx, hy, hz, 2.2, 2.2, 0, 0, 0.7, 0.25, 1, 0.3, 2, 0, 0, 0)
    if (rnd() < dt * 20) fxSparks(hx, hy, hz, 2, 3, 2.2, 1, 3, { grav: 4, size: 0.05 })
    if (rnd() < dt * 4)
      fxSmoke(
        hx,
        hy,
        hz,
        rr(-0.2, 0.2),
        rr(0.4, 0.9),
        rr(-0.2, 0.2),
        rr(0.6, 1.1),
        0.25,
        0.5,
        0.2,
        0.15,
        0.25,
        0.3,
        { drag: 1 },
      )
    this.hum = (this.hum || 0) - dt
    if (this.hum <= 0) {
      this.hum = 0.42
      sfx('plasma', this.x, this.z, 0.45 + 0.35 * this.heat, this.heat)
    }
  }
  updGuard(dt: number, d: TowerDef, lvl: number) {
    for (let i = this.men.length - 1; i >= 0; i--) if (this.men[i]!.gone) this.men.splice(i, 1)
    if (this.men.length < d.n![lvl]!) {
      this.respawn -= dt
      if (this.respawn <= 0) {
        this.respawn = this.men.length === 0 && G.t < 4 ? 0.5 : d.rate[lvl]!
        spawnFootman(this)
      }
    }
  }
  dispose() {
    this.alive = false
    this.em.alive = false
    LT.emitters[this.idx] = null
    this.clearModel(false)
    R.scene.remove(this.group)
    this.pad.tower = null
  }
}
const _ap2 = { x: 0, y: 0, z: 0, tx: 0, tz: 0 }

function shootArrow(
  x: number,
  y: number,
  z: number,
  m: Monster,
  dmg: number,
  tower: Tower,
  o?: { bolt?: boolean; poison?: [number, number] | null; pierce?: number } | null,
) {
  const bolt = !!(o && o.bolt),
    dist = Math.hypot(m.x - x, m.z - z),
    T = bolt ? clamp(dist / 26, 0.1, 0.42) : clamp(dist / 14, 0.22, 0.62),
    q = aimPoint(m, T, _ap2)
  G.arrows.push({
    x0: x,
    y0: y,
    z0: z,
    tx: q.x,
    ty: q.y,
    tz: q.z,
    t: 0,
    T,
    m,
    dmg,
    tower,
    x,
    y,
    z,
    dx: 0,
    dy: 0,
    dz: 1,
    arc: bolt ? 0.05 + dist * 0.015 : 0.25 + dist * 0.07,
    alive: true,
    lI: bolt ? 14 : 22,
    lCol: o && o.poison ? 0x70ff50 : bolt ? 0xb0d0ff : 0xff9040,
    lx: x,
    ly: y,
    lz: z,
    lseed: rnd() * 9,
    ember: 0,
    bolt,
    pierce: (o && o.pierce) || 0,
    poison: (o && o.poison) || null,
  })
}
function arrowMatrix(x: number, y: number, z: number, dx: number, dy: number, dz: number, sc = 1) {
  _tq.setFromUnitVectors(_tz, _tv.set(dx, dy, dz).normalize())
  return _tm.compose(_tv.set(x, y, z), _tq, _ts.set(sc, sc, sc))
}
function drawBoltTrail(a: Arrow, hx: number, hy: number, hz: number) {
  KIT.bolt.put(arrowMatrix(a.x, a.y, a.z, a.dx, a.dy, a.dz), 0, null)
  FX.segs.push(
    hx,
    hy,
    hz,
    0.05,
    hx - a.dx * 2.2,
    hy - a.dy * 2.2,
    hz - a.dz * 2.2,
    0,
    1.6,
    1.9,
    2.4,
    0.6,
  )
  FX.add.push(hx, hy, hz, 0.9, 0.9, 0, 0, 0.6, 0.7, 1, 0.18, 2, 0, 0, 0)
}

function drawVenomTrail(a: Arrow, dt: number, hx: number, hy: number, hz: number) {
  KIT.arrow.put(arrowMatrix(a.x, a.y, a.z, a.dx, a.dy, a.dz), 0, null)
  FX.segs.push(
    hx,
    hy,
    hz,
    0.055,
    hx - a.dx * 0.95,
    hy - a.dy * 0.95,
    hz - a.dz * 0.95,
    0.0,
    0.7,
    2.6,
    0.4,
    0.85,
  )
  FX.add.push(hx, hy, hz, 0.3, 0.3, 0, 0, 1.2, 3.6, 0.7, 1, 0, 0, 0, 0)
  FX.add.push(hx, hy, hz, 1.0, 1.0, 0, 0, 0.3, 1, 0.2, 0.22, 2, 0, 0, 0)
  a.ember += dt * 20
  while (a.ember > 1) {
    a.ember -= 1
    fxPart(
      hx,
      hy,
      hz,
      rr(-0.3, 0.3),
      rr(-0.4, 0.1),
      rr(-0.3, 0.3),
      rr(0.25, 0.5),
      0.05,
      0.6,
      2.4,
      0.4,
      { drag: 1.5, grav: 1.5 },
    )
  }
}

function drawFlameTrail(a: Arrow, dt: number, hx: number, hy: number, hz: number) {
  KIT.arrow.put(arrowMatrix(a.x, a.y, a.z, a.dx, a.dy, a.dz), 0, null)
  FX.segs.push(
    hx,
    hy,
    hz,
    0.055,
    hx - a.dx * 0.95,
    hy - a.dy * 0.95,
    hz - a.dz * 0.95,
    0.0,
    2.6,
    1.05,
    0.25,
    0.85,
  )
  FX.add.push(hx, hy, hz, 0.3, 0.3, 0, 0, 3.6, 1.9, 0.5, 1, 0, 0, 0, 0)
  FX.add.push(hx, hy, hz, 1.0, 1.0, 0, 0, 1, 0.45, 0.12, 0.22, 2, 0, 0, 0)
  a.ember += dt * 26
  while (a.ember > 1) {
    a.ember -= 1
    fxPart(
      hx,
      hy,
      hz,
      rr(-0.4, 0.4),
      rr(-0.1, 0.6),
      rr(-0.4, 0.4),
      rr(0.25, 0.6),
      0.05,
      2.6,
      1.1,
      0.2,
      { drag: 1.5, rise: 0.6 },
    )
  }
}

function landArrow(a: Arrow, m: Monster | null, B: GameState['B'], sc: number) {
  if (m && !m.dead && m.hp > 0 && dist2(a.tx, a.tz, m.x, m.z) < 1.0) {
    if (a.poison) {
      fxSparks(a.x, a.y, a.z, 5, 2.4, 0.6, 2.4, 0.4, { size: 0.055, grav: 6 })
      fxTimed(2, a.x, a.y, a.z, 0.9, 0.9, 0.5, 1.6, 0.3, 0.8, 0.12)
    } else if (a.bolt) {
      fxSparks(a.x, a.y, a.z, 9, 4.5, 2.6, 2.4, 2, { size: 0.06, grav: 6 })
      fxTimed(2, a.x, a.y, a.z, 1.4, 1.4, 1.6, 1.6, 1.8, 0.8, 0.14)
    } else {
      fxSparks(a.x, a.y, a.z, 5, 3, 3, 1.5, 0.4, { size: 0.055, grav: 6 })
      fxTimed(2, a.x, a.y, a.z, 0.9, 0.9, 1.6, 0.8, 0.25, 0.8, 0.12)
    }
    sfx('arrowHit', a.x, a.z, a.bolt ? 0.9 : 0.55, a.bolt ? 0 : rnd())
    if (
      hitMonster(
        m,
        a.dmg,
        'arrow',
        a.dx * (a.bolt ? 2.5 : 1),
        a.dz * (a.bolt ? 2.5 : 1),
        a.tower,
        a.pierce,
      ) === false &&
      a.poison &&
      !m.dead &&
      m.hp > 0 &&
      !m.eth
    )
      poisonMonster(m, a.poison[0], a.poison[1], a.tower)
  } else if (!m || !m.fly) {
    const gy = B.heightAt(a.x, a.z)
    G.stuck.push({
      x: a.x,
      y: gy + 0.12 * sc,
      z: a.z,
      dx: a.dx,
      dy: Math.min(-0.5, a.dy),
      dz: a.dz,
      life: 3.2,
      bolt: a.bolt,
      green: !!a.poison,
    })
    fxSparks(a.x, gy + 0.1, a.z, 3, 2, 3, 1.5, 0.4, { size: 0.05 })
  }
}

function updateArrows(dt: number) {
  const A = G.arrows,
    B = G.B
  for (let i = A.length - 1; i >= 0; i--) {
    const a = A[i]!
    a.t += dt
    const u = Math.min(1, a.t / a.T),
      m = a.m
    if (m && !m.dead && m.hp > 0) {
      const q = aimPoint(m, Math.max(0, a.T - a.t), _ap2),
        k = Math.min(1, dt * 9)
      a.tx = lerp(a.tx, q.x, k)
      a.ty = lerp(a.ty, q.y, k)
      a.tz = lerp(a.tz, q.z, k)
    }
    const px = a.x,
      py = a.y,
      pz = a.z
    a.x = lerp(a.x0, a.tx, u)
    a.z = lerp(a.z0, a.tz, u)
    a.y = lerp(a.y0, a.ty, u) + a.arc * 4 * u * (1 - u)
    const dx = a.x - px,
      dy = a.y - py,
      dz = a.z - pz,
      l = Math.hypot(dx, dy, dz) || 1
    a.dx = dx / l
    a.dy = dy / l
    a.dz = dz / l
    a.lx = a.x
    a.ly = a.y
    a.lz = a.z
    const sc = a.bolt ? 1.8 : 1,
      hx = a.x + a.dx * 0.25 * sc,
      hy = a.y + a.dy * 0.25 * sc,
      hz = a.z + a.dz * 0.25 * sc
    if (a.bolt) drawBoltTrail(a, hx, hy, hz)
    else if (a.poison) drawVenomTrail(a, dt, hx, hy, hz)
    else drawFlameTrail(a, dt, hx, hy, hz)
    if (u >= 1) {
      a.alive = false
      swapRemove(A, i)
      landArrow(a, m, B, sc)
    }
  }
}

function updateStuckArrows(dt: number) {
  const St = G.stuck
  for (let i = St.length - 1; i >= 0; i--) {
    const s = St[i]!
    s.life -= dt
    if (s.life <= 0) {
      swapRemove(St, i)
      continue
    }
    ;(s.bolt ? KIT.bolt : KIT.arrow).put(
      arrowMatrix(s.x, s.y - Math.max(0, 0.5 - s.life) * 0.5, s.z, s.dx, s.dy, s.dz),
      0,
      null,
    )
    if (s.life > 1.4 && !s.bolt && !s.green) {
      FX.add.push(
        s.x - s.dx * 0.25,
        s.y - s.dy * 0.25 + 0.04,
        s.z - s.dz * 0.25,
        0.2,
        0.2,
        0,
        0,
        3,
        1.4,
        0.3,
        Math.min(1, s.life - 1.4),
        0,
        0,
        0,
        0,
      )
      if (rnd() < dt * 5)
        fxPart(
          s.x,
          s.y + 0.1,
          s.z,
          rr(-0.1, 0.1),
          rr(0.4, 0.9),
          rr(-0.1, 0.1),
          0.6,
          0.045,
          2.4,
          1,
          0.2,
          { drag: 0.5, wob: 1 },
        )
    }
  }
}

function updateShells(dt: number) {
  const Sh = G.shells
  for (let i = Sh.length - 1; i >= 0; i--) {
    const s = Sh[i]!
    s.t += dt
    if (s.rocket) {
      if (updRocket(s, dt)) swapRemove(Sh, i)
      continue
    }
    const u = Math.min(1, s.t / s.T!)
    s.x = lerp(s.x0!, s.tx, u)
    s.z = lerp(s.z0!, s.tz, u)
    s.y = lerp(s.y0!, s.ty, u) + s.arc! * 4 * u * (1 - u)
    _tm.compose(
      _tv.set(s.x, s.y, s.z),
      _tq.setFromAxisAngle(_tz, s.t * 9),
      _ts.setScalar(s.big ? 1.7 : 1),
    )
    KIT.shell.put(_tm, 0, null)
    FX.add.push(s.x, s.y + 0.1, s.z, 0.3, 0.3, 0, 0, 3.2, 1.5, 0.3, 1, 0, 0, 0, 0)
    s.sm += dt * 30
    while (s.sm > 1) {
      s.sm -= 1
      fxSmoke(
        s.x,
        s.y,
        s.z,
        rr(-0.1, 0.1),
        rr(0, 0.2),
        rr(-0.1, 0.1),
        rr(0.5, 0.9),
        0.16,
        0.3,
        0.26,
        0.25,
        0.25,
        0.32,
        { drag: 1 },
      )
      if (rnd() < 0.5)
        fxPart(
          s.x,
          s.y,
          s.z,
          rr(-0.5, 0.5),
          rr(-0.2, 0.5),
          rr(-0.5, 0.5),
          0.4,
          0.05,
          2.5,
          1.1,
          0.2,
          { grav: 2 },
        )
    }
    if (u >= 1) {
      swapRemove(Sh, i)
      explodeAt(s.tx, s.ty, s.tz, s.dmg, s.splash, s.tower, s.stagger!)
    }
  }
}

export function updateProjectiles(dt: number) {
  updateArrows(dt)
  updateStuckArrows(dt)
  updateShells(dt)
  updateFields(dt)
}
const _rk = { x: 0, y: 0, z: 0, tx: 0, tz: 0 }
function updRocket(s: Shell, dt: number) {
  const m = s.m
  if (m && !m.dead && m.hp > 0) {
    const d = Math.hypot(m.x - s.x, m.z - s.z),
      q = aimPoint(m, Math.min(1, d / Math.max(6, s.sp!)), _rk)
    s.tx = q.x
    s.ty = q.y - m.hitH * 0.5
    s.tz = q.z
  }
  const dx = s.tx - s.x,
    dy = s.ty - s.y,
    dz = s.tz - s.z,
    dl = Math.hypot(dx, dy, dz) || 1,
    boost = s.t < 0.32
  s.sp = Math.min(16, s.sp! + dt * 26)
  let vx = s.vx,
    vy = s.vy,
    vz = s.vz
  const vl = Math.hypot(vx!, vy!, vz!) || 1,
    k = Math.min(1, dt * (boost ? 1.5 : 6 + s.t * 6))
  const wob = Math.sin(s.t * 13 + s.wob!) * 0.25 * sat(1 - s.t)
  vx = lerp(vx! / vl, dx / dl, k) + (wob * dz) / dl
  vy = lerp(vy! / vl, boost ? 1 : dy / dl, k)
  vz = lerp(vz! / vl, dz / dl, k) - (wob * dx) / dl
  const nl = Math.hypot(vx, vy, vz) || 1
  s.vx = (vx / nl) * s.sp
  s.vy = (vy / nl) * s.sp
  s.vz = (vz / nl) * s.sp
  s.x += s.vx * dt
  s.y += s.vy * dt
  s.z += s.vz * dt
  const nx = s.vx / s.sp,
    ny = s.vy / s.sp,
    nz = s.vz / s.sp
  KIT.rocket.put(arrowMatrix(s.x, s.y, s.z, nx, ny, nz), 0, null)
  const bx = s.x - nx * 0.35,
    by = s.y - ny * 0.35,
    bz = s.z - nz * 0.35
  FX.add.push(bx, by, bz, 0.4, 0.4, 0, 0, 4, 2.4, 0.9, 1, 0, 0, 0, 0)
  FX.add.push(bx, by, bz, 1.3, 1.3, 0, 0, 1.2, 0.55, 0.15, 0.3, 2, 0, 0, 0)
  FX.segs.push(bx, by, bz, 0.07, bx - nx * 0.8, by - ny * 0.8, bz - nz * 0.8, 0, 3, 1.6, 0.5, 0.8)
  s.sm += dt * 40
  while (s.sm > 1) {
    s.sm -= 1
    fxSmoke(
      bx,
      by,
      bz,
      rr(-0.15, 0.15),
      rr(0, 0.25),
      rr(-0.15, 0.15),
      rr(0.8, 1.5),
      0.17,
      0.5,
      0.3,
      0.28,
      0.27,
      0.36,
      { drag: 1.2, rise: 0.1 },
    )
  }
  const gy = G.B.heightAt(s.x, s.z)
  if (dl < 0.45 || s.y < gy + 0.05 || s.t > 4) {
    explodeAt(s.x, Math.max(gy, Math.min(s.y, s.ty)) + 0.05, s.z, s.dmg, s.splash, s.tower)
    return true
  }
  return false
}
function explodeAt(
  x: number,
  y: number,
  z: number,
  dmg: number,
  splash: number,
  tower: Tower,
  stagger?: [number, number] | null,
) {
  const sc = splash / 1.7
  fxExplosion(x, y, z, sc)
  FX.decals.add(G.B.heightAt, x, z, splash * 1.2, 0.016, 0.013, 0.011, 0.85, 45)
  sfx('explode', x, z, 1, clamp(sc - 0.6, 0, 1))
  for (const m of G.mons) {
    if (m.dead || m.hp <= 0 || m.fly || !m.vis) continue
    const d = Math.hypot(m.x - x, m.z - z)
    if (d > splash + m.rad) continue
    const k = lerp(1, 0.45, sat(d / splash)),
      l = d || 1
    if (stagger) slowMonster(m, stagger[0], stagger[1])
    hitMonster(m, dmg * k, 'blast', (m.x - x) / l, (m.z - z) / l, tower)
  }
  for (let i = 0; i < 5; i++) {
    _tm.compose(
      _tv.set(x + rr(-0.3, 0.3), y + 0.2, z + rr(-0.3, 0.3)),
      _tq.set(rr(-1, 1), rr(-1, 1), rr(-1, 1), 1).normalize(),
      _ts.set(0.6, 0.6, 0.6),
    )
    addDebris(
      KIT.rubble,
      _tm,
      [0.5, 0.45, 0.4],
      rr(-3, 3),
      rr(3, 6),
      rr(-3, 3),
      rr(4, 10),
      rr(1.6, 2.6),
    )
  }
}

function addField(x: number, z: number, rt: [number, number, number], tower: Tower) {
  const F = G.fields
  for (const f of F)
    if (dist2(f.x, f.z, x, z) < 0.5) {
      f.t = Math.max(f.t, rt[2])
      return
    }
  if (F.length > 40) return
  const y = G.B.heightAt(x, z),
    arms = []
  for (let i = 0; i < 5; i++) arms.push(rnd() * TAU)
  F.push({
    x,
    y,
    z,
    r: rt[0],
    dps: rt[1],
    t: rt[2],
    max: rt[2],
    tower,
    arms,
    zap: 0,
    seed: rnd() * 9,
  })
  FX.decals.add(G.B.heightAt, x, z, rt[0] * 0.9, 0.01, 0.016, 0.03, 0.5, rt[2] + 2)
}
function updateFields(dt: number) {
  const F = G.fields
  if (!F.length) return
  const id = G.t
  for (let i = F.length - 1; i >= 0; i--) {
    const f = F[i]
    f!.t -= dt
    if (f!.t <= 0 || G.phase !== 'play') {
      swapRemove(F, i)
      continue
    }
    const k = Math.min(1, f!.t * 1.5, (f!.max - f!.t) * 6 + 0.3),
      r2 = (f!.r + 0.2) ** 2
    for (const m of G.mons) {
      if (m.dead || m.hp <= 0 || m.fly || !m.vis || m.shockAt === id) continue
      if (dist2(m.x, m.z, f!.x, f!.z) > r2 + m.rad * m.rad) continue
      m.shockAt = id
      slowMonster(m, 0.3, 0.3)
      burnMonster(m, f!.dps * dt, f!.tower, 'shock')
    }
    FX.add.push(
      f!.x,
      f!.y + 0.1,
      f!.z,
      f!.r * 2.4,
      f!.r * 2.4,
      0,
      0,
      0.25,
      0.5,
      1.2,
      0.35 * k,
      4,
      f!.seed,
      0.5,
      1,
    )
    f!.zap -= dt
    if (f!.zap <= 0) {
      f!.zap = rr(0.05, 0.12)
      const a = f!.arms[Math.floor(rnd() * f!.arms.length)]! + rr(-0.3, 0.3),
        r = f!.r * rr(0.6, 1.1),
        ex = f!.x + Math.cos(a) * r,
        ez = f!.z + Math.sin(a) * r
      fxBolt(
        [f!.x + rr(-0.15, 0.15), f!.y + 0.06, f!.z + rr(-0.15, 0.15)],
        [ex, G.B.heightAt(ex, ez) + 0.05, ez],
        0.1,
        [0.45, 0.75, 1.6],
        0.03 * k + 0.01,
      )
      if (rnd() < 0.3)
        fxPart(
          ex,
          G.B.heightAt(ex, ez) + 0.08,
          ez,
          0,
          rr(0.5, 1.2),
          0,
          rr(0.2, 0.4),
          0.05,
          1,
          1.6,
          3,
          { drag: 1 },
        )
    }
  }
}
