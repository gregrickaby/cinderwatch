import * as THREE from 'three'
import { C } from './00-util'
import { COL, SH } from './10-gfx'
import { R } from './20-post'
import { MAT } from './31-terrain'
import { FX, LT } from './40-fx'
import { WX, setWeather } from './41-weather'
import type { Biome, Board, Look } from './types'

const COL0 = Object.assign({}, COL)
export const BIOMES: Biome[] = [
  {
    key: 'ashen',
    name: 'Ashen Pass',
    col: {},
    strata: [0x8f8474, 0x3c3f4c, 0x66564a, 0x767a86, 0x70503f, 0x4c4f5c, 0x9a8e7c, 0x55483e],
    hemi: [0x6d83bd, 0x1c1f2a, 1.15],
    moon: [0xa9c0f6, 1.55],
    fill: [0x4a5f96, 0.3],
    moonPos: [14, 44, -34],
    clear: [0.0035, 0.005, 0.011],
    mistAmb: [0.05, 0.08, 0.14],
    mist: [-0.3, 0.42, 0.75, 0.1],
    sky: [0.012, 0.022, 0.045],
    lift: [0.01, 0.016, 0.03],
    sat: 0.92,
    expo: 1,
    sprAmb: [0.05, 0.065, 0.1],
    cover: [0, 0.55, 0.3, 0.5],
    coverCol: [1, 1, 1],
    coverP: [0.7, 0.6, 0, 0],
    wat: [0, 1, 1, 0],
    watA: [0.012, 0.02, 0.03],
    watB: [0.3, 0.4, 0.5],
    fall: [0, 1, 1, 0],
    fallA: [0.022, 0.034, 0.054],
    fallB: [0.2, 0.27, 0.38],
    spray: 'water',
    relief: [1.7, 0.5, 1, 0],
    puddles: 11,
    ponds: 1,
    sway: 1,
    wind: 1,
    wx: {
      n: [0.05, 0],
      velA: [0.35, -0.12, 0.18],
      swayA: [0.5, 0.5],
      sizeA: [0.03, 0.055],
      colA: [0.75, 0.8, 0.95, 1],
      alA: [0.5, 0, 0],
      yA: [-1, 9],
      velB: [0, 0, 0],
      swayB: [0, 0],
      sizeB: [0.05, 0.05],
      colB: [1, 1, 1, 1],
      alB: [0, 0, 0],
      yB: [0, 1],
      amb: [0.1, 0.14, 0.22],
    },
    mobs: { ghoul: 1.6, wraith: 1.6, necro: 1.5 },
    early: { wraith: 3, necro: 5 },
    boss: ['giant', 'ogre'],
    tints: { wisp: [0.75, 0.6, 1.3] },
    wispHex: 0xb090ff,
    trees: [['tree', 13, 2.6, 4.6]],
    stumps: 6,
    rocks: 70,
    tufts: 320,
    webs: 4,
  },
  {
    key: 'frost',
    name: 'Frostfall',
    col: {
      stone: 0x6f7b90,
      stoneD: 0x454e60,
      stoneL: 0x9aa7b8,
      earth: 0x4b4a50,
      earthD: 0x2f3038,
      grass: 0x5a6068,
      grassD: 0x40454e,
      moss: 0x55606a,
      road: 0x7a808c,
      roadD: 0x555a66,
      mud: 0x3a3e48,
      bark: 0x2e2a2a,
      tuftA: 0x6f7a80,
      tuftB: 0xa9b4bc,
      leaf: 0x1d382f,
      leafL: 0x2c4f42,
    },
    strata: [0x7d8aa0, 0x3a4254, 0x5d6678, 0x9fb4c8, 0x4b5468, 0x6a7890, 0xb8cadb, 0x475062],
    hemi: [0x86a8e0, 0x323c50, 1.1],
    moon: [0xc6dcff, 1.38],
    fill: [0x5f7fb4, 0.28],
    moonPos: [16, 42, -34],
    clear: [0.0045, 0.0075, 0.015],
    mistAmb: [0.1, 0.14, 0.21],
    mist: [-0.3, 0.5, 0.7, 0.12],
    sky: [0.03, 0.05, 0.085],
    lift: [0.012, 0.02, 0.036],
    sat: 0.9,
    expo: 0.86,
    sprAmb: [0.1, 0.125, 0.17],
    cover: [1, 0.5, 0.34, 0.8],
    coverCol: [0.5, 0.56, 0.66],
    coverP: [0.74, 0.85, 0.32, 0],
    wat: [1, 0, 0.3, 0.35],
    watA: [0.03, 0.075, 0.12],
    watB: [0.4, 0.48, 0.58],
    fall: [1, 0, 0.96, 0],
    fallA: [0.1, 0.17, 0.27],
    fallB: [0.46, 0.58, 0.72],
    spray: 'none',
    relief: [1.5, 0.4, 1.15, 0],
    puddles: 8,
    ponds: 2,
    sway: 0.8,
    wind: 1.25,
    beacon: 0.8,
    wx: {
      n: [0.68, 0.16],
      velA: [0.55, -1.5, 0.3],
      swayA: [0.28, 1.1],
      sizeA: [0.055, 0.1],
      colA: [1, 1.05, 1.15, 1],
      alA: [0.95, 0, 0.12],
      yA: [-3, 15],
      velB: [2.6, -1.1, 1.3],
      swayB: [0.5, 1.6],
      sizeB: [0.035, 0.06],
      colB: [0.95, 1, 1.1, 1],
      alB: [0.6, 0, 0.5],
      yB: [-2, 9],
      amb: [0.4, 0.48, 0.62],
    },
    mobs: { wolf: 2.4, golem: 1.8, wraith: 1.3, toad: 0, wisp: 0.5, slime: 0.6 },
    early: { wolf: 2, golem: 6 },
    boss: ['jotun'],
    tints: {
      wolf: [1.9, 2.0, 2.2],
      golem: [0.8, 1.05, 1.5],
      wisp: [0.5, 0.9, 1.5],
      gargoyle: [0.9, 1.1, 1.4],
      toad: [0.8, 1.1, 1.4],
      brute: [1.3, 1.25, 3.0],
    },
    wispHex: 0x80c0ff,
    trees: [
      ['pine', 17, 2.8, 5.4],
      ['tree', 4, 2.6, 4.2],
    ],
    stumps: 4,
    rocks: 52,
    tufts: 110,
    webs: 0,
  },
  {
    key: 'fen',
    name: 'Mirefen',
    col: {
      stone: 0x5c6858,
      stoneD: 0x384234,
      stoneL: 0x84907a,
      earth: 0x3b3a28,
      earthD: 0x24261a,
      grass: 0x40582c,
      grassD: 0x2c3e22,
      moss: 0x4c682e,
      road: 0x6c6a56,
      roadD: 0x48483a,
      mud: 0x2a281c,
      bark: 0x2c2820,
      tuftA: 0x486a30,
      tuftB: 0x7a8a40,
      leaf: 0x2a4626,
      leafL: 0x4c6c34,
    },
    strata: [0x5a5a40, 0x2c3226, 0x4a4030, 0x66705a, 0x3a3020, 0x44503a, 0x777a5c, 0x33382a],
    hemi: [0x4f9482, 0x1a2218, 1.05],
    moon: [0xa6e6c4, 1.3],
    fill: [0x2f6f66, 0.3],
    moonPos: [10, 46, -32],
    clear: [0.003, 0.007, 0.006],
    mistAmb: [0.035, 0.1, 0.075],
    mist: [-0.1, 0.62, 1.1, 0.12],
    sky: [0.018, 0.05, 0.036],
    lift: [0.008, 0.02, 0.016],
    sat: 0.94,
    expo: 1.02,
    sprAmb: [0.04, 0.08, 0.065],
    cover: [0.85, 0.8, 1.1, 0.55],
    coverCol: [0.075, 0.125, 0.05],
    coverP: [0.92, 0.3, 0.4, 0],
    wat: [3, 0.3, 0.55, 0],
    watA: [0.012, 0.026, 0.012],
    watB: [0.1, 0.2, 0.045],
    fall: [0, 0.8, 0.9, 0],
    fallA: [0.016, 0.034, 0.018],
    fallB: [0.17, 0.27, 0.18],
    spray: 'water',
    relief: [1.0, 0.3, 0.7, 0],
    puddles: 15,
    ponds: 4,
    sway: 0.6,
    wind: 0.7,
    wx: {
      n: [0.045, 0.09],
      velA: [0.12, 0.02, 0.08],
      swayA: [1.3, 0.45],
      sizeA: [0.05, 0.085],
      colA: [1.3, 1.9, 0.4, 0],
      alA: [1, 1.3, 0],
      yA: [0.3, 3.4],
      velB: [0.2, -0.07, 0.12],
      swayB: [0.6, 0.4],
      sizeB: [0.03, 0.05],
      colB: [0.7, 0.95, 0.7, 1],
      alB: [0.5, 0, 0],
      yB: [-1, 7],
      amb: [0.09, 0.2, 0.15],
    },
    mobs: { toad: 3.5, wisp: 2.4, spider: 2, brood: 2, slime: 1.6, mummy: 0, bomber: 0.5 },
    early: { toad: 2, wisp: 3, brood: 6 },
    boss: ['queen'],
    tints: {
      golem: [0.75, 1.0, 0.6],
      wisp: [0.5, 1.4, 0.7],
      wolf: [0.7, 0.75, 0.6],
      gargoyle: [0.8, 1, 0.8],
    },
    wispHex: 0x70ffa0,
    trees: [
      ['willow', 9, 3.0, 4.6],
      ['tree', 5, 2.6, 4.4],
    ],
    stumps: 8,
    rocks: 42,
    tufts: 420,
    webs: 3,
  },
  {
    key: 'ember',
    name: 'Emberscar',
    col: {
      stone: 0x403c42,
      stoneD: 0x242228,
      stoneL: 0x5e5a62,
      earth: 0x2e2728,
      earthD: 0x1c1819,
      grass: 0x3a2f2c,
      grassD: 0x261e1c,
      moss: 0x3a3230,
      road: 0x5e5652,
      roadD: 0x3c3634,
      mud: 0x1e1716,
      bark: 0x15110f,
      tuftA: 0x3a2c24,
      tuftB: 0x6a4a30,
    },
    strata: [0x3a363c, 0x1c1a20, 0x5a2a22, 0x2a262c, 0x6e3a24, 0x242026, 0x4a4650, 0x301a18],
    hemi: [0x5c5470, 0x2c140e, 1.18],
    moon: [0xc0b0d0, 1.32],
    fill: [0xd04a20, 0.2],
    moonPos: [18, 40, -32],
    clear: [0.008, 0.004, 0.006],
    mistAmb: [0.09, 0.05, 0.05],
    mist: [-0.3, 0.5, 0.9, 0.1],
    sky: [0.02, 0.006, 0.002],
    lift: [0.02, 0.011, 0.012],
    sat: 0.96,
    expo: 1,
    sprAmb: [0.09, 0.05, 0.04],
    cover: [0.8, 0.74, 1.0, 0.6],
    coverCol: [0.1, 0.092, 0.1],
    coverP: [0.97, 0.4, 0.4, 0],
    wat: [2, 1, 1.5, 0.5],
    watA: [0.22, 0.02, 0],
    watB: [0.03, 0.026, 0.03],
    fall: [2, 0.45, 1.2, 0],
    fallA: [2.1, 0.56, 0.07],
    fallB: [0.2, 0.02, 0.008],
    spray: 'lava',
    relief: [1.9, 0.7, 1.1, 0],
    puddles: 0,
    ponds: 2,
    sway: 0.7,
    wind: 0.9,
    bankGlow: 1,
    vein: 1,
    wx: {
      n: [0.26, 0.12],
      velA: [0.3, -0.42, 0.16],
      swayA: [0.5, 0.7],
      sizeA: [0.035, 0.07],
      colA: [0.3, 0.28, 0.3, 1],
      alA: [0.85, 0, 0],
      yA: [-3, 14],
      velB: [0.2, 0.85, 0.12],
      swayB: [0.7, 0.9],
      sizeB: [0.03, 0.05],
      colB: [2.6, 0.9, 0.14, 0],
      alB: [1, 2.2, 0.3],
      yB: [-2, 10],
      amb: [0.5, 0.3, 0.26],
    },
    mobs: { bomber: 2.4, gargoyle: 2, golem: 1.8, toad: 0, slime: 0.5, wisp: 1.4 },
    early: { bomber: 2, gargoyle: 4, golem: 6 },
    boss: ['colossus'],
    tints: {
      golem: [1.5, 0.5, 0.26],
      wolf: [0.75, 0.45, 0.4],
      wisp: [1.5, 0.6, 0.2],
      gargoyle: [1.2, 0.7, 0.6],
      toad: [1.2, 0.7, 0.5],
    },
    wispHex: 0xff8030,
    trees: [['charred', 11, 2.6, 4.4]],
    stumps: 4,
    rocks: 80,
    tufts: 40,
    webs: 0,
  },
  {
    key: 'dunes',
    name: 'Duskmesa',
    col: {
      stone: 0xb08e6c,
      stoneD: 0x7a5c48,
      stoneL: 0xd4b48c,
      earth: 0xa88c66,
      earthD: 0x7c6448,
      grass: 0xbca27a,
      grassD: 0x927856,
      moss: 0x7a7444,
      road: 0xa89478,
      roadD: 0x786652,
      mud: 0x64503a,
      bark: 0x4c3a28,
      tuftA: 0x8a8048,
      tuftB: 0xc0a860,
      leaf: 0x38582e,
      leafL: 0x66863e,
    },
    strata: [0xb8845c, 0x8e5a40, 0xd6b080, 0x744a38, 0xc89866, 0x9c6a4c, 0xe4cca0, 0x805640],
    hemi: [0x6a6fc0, 0x3c3040, 1.1],
    moon: [0xd6c8ff, 1.5],
    fill: [0x2f8f9a, 0.34],
    moonPos: [26, 24, -36],
    clear: [0.006, 0.005, 0.014],
    mistAmb: [0.07, 0.07, 0.13],
    mist: [-0.3, 0.4, 0.5, 0.1],
    sky: [0.03, 0.03, 0.06],
    lift: [0.014, 0.012, 0.03],
    sat: 0.95,
    expo: 0.9,
    sprAmb: [0.08, 0.075, 0.11],
    cover: [0.9, 0.76, 0.9, 0.6],
    coverCol: [0.42, 0.33, 0.22],
    coverP: [0.95, 0.5, 0.25, 0.05],
    wat: [0, 1, 1, 0],
    watA: [0.008, 0.04, 0.045],
    watB: [0.3, 0.4, 0.4],
    fall: [0, 1, 1, 0],
    fallA: [0.02, 0.06, 0.07],
    fallB: [0.24, 0.36, 0.38],
    spray: 'water',
    relief: [1.4, 0.25, 0.8, 0.55],
    puddles: 0,
    ponds: 2,
    sway: 1.3,
    wind: 1.2,
    beacon: 0.62,
    wx: {
      n: [0.1, 0.22],
      velA: [0.5, -0.05, 0.25],
      swayA: [0.6, 0.5],
      sizeA: [0.03, 0.05],
      colA: [0.95, 0.78, 0.6, 1],
      alA: [0.5, 0, 0],
      yA: [-1, 8],
      velB: [4.2, -0.1, 1.9],
      swayB: [0.25, 1.2],
      sizeB: [0.025, 0.045],
      colB: [0.9, 0.72, 0.55, 1],
      alB: [0.42, 0, 0.9],
      yB: [-0.5, 4.5],
      amb: [0.3, 0.22, 0.3],
    },
    mobs: { mummy: 3, scarab: 2.4, spider: 0.6, bomber: 1.3, ghoul: 1.3, toad: 0, slime: 0.4 },
    early: { mummy: 4, scarab: 2 },
    boss: ['king'],
    tints: {
      golem: [1.5, 1.1, 0.72],
      wolf: [1.5, 1.2, 0.8],
      wisp: [1.4, 1.0, 0.4],
      gargoyle: [1.5, 1.2, 0.9],
      toad: [1.3, 1.1, 0.7],
    },
    wispHex: 0xffc060,
    trees: [
      ['palm', 9, 3.0, 4.6],
      ['tree', 2, 2.4, 3.4],
    ],
    stumps: 2,
    rocks: 44,
    tufts: 150,
    webs: 0,
  },
]
export const BIOME = { start: 0 }
export function biomeFor(index: number) {
  return BIOMES[(((BIOME.start + index) % BIOMES.length) + BIOMES.length) % BIOMES.length]
}
export function applyBiomePalette(b: Biome) {
  Object.assign(COL, COL0)
  for (const k in b.col) COL[k as keyof typeof COL] = C(b.col[k]!)
}

const LOOK: { cur: Look | null; to: Look | null; bio: Biome | null } = {
  cur: null,
  to: null,
  bio: null,
}
function lookOf(b: Biome): Look {
  return {
    hs: C(b.hemi[0]),
    hg: C(b.hemi[1]),
    hi: [b.hemi[2]],
    mc: C(b.moon[0]),
    mi: [b.moon[1]],
    fc: C(b.fill[0]),
    fi: [b.fill[1]],
    clear: b.clear.slice(),
    mAmb: b.mistAmb.slice(),
    mist: b.mist.slice(),
    sky: b.sky.slice(),
    lift: b.lift.slice(),
    grade: [b.sat, b.expo],
    amb: b.sprAmb.slice(),
    wamb: b.wx.amb.slice(),
  }
}
const _lc = new THREE.Color()
function applyLook(L: Look) {
  LT.hemi.color.setRGB(L.hs[0]!, L.hs[1]!, L.hs[2]!)
  LT.hemi.groundColor.setRGB(L.hg[0]!, L.hg[1]!, L.hg[2]!)
  LT.hemi.intensity = L.hi[0]!
  LT.moon.color.setRGB(L.mc[0]!, L.mc[1]!, L.mc[2]!)
  LT.moon.intensity = L.mi[0]!
  LT.fill.color.setRGB(L.fc[0]!, L.fc[1]!, L.fc[2]!)
  LT.fill.intensity = L.fi[0]!
  R.renderer.setClearColor(_lc.setRGB(L.clear[0]!, L.clear[1]!, L.clear[2]!), 1)
  const a = R.mats.atmo.uniforms,
    c = R.mats.comp.uniforms
  a.uMistAmb!.value.set(L.mAmb[0], L.mAmb[1], L.mAmb[2])
  a.uMist!.value.set(L.mist[0], L.mist[1], L.mist[2], L.mist[3])
  SH.uSky.value.setRGB(L.sky[0]!, L.sky[1]!, L.sky[2]!)
  c.uLift!.value.set(L.lift[0], L.lift[1], L.lift[2])
  c.uGrade!.value.y = L.grade[0]
  R.exposure = L.grade[1]!
  FX.alpha.mesh.material.uniforms.uAmb!.value.set(L.amb[0], L.amb[1], L.amb[2])
  WX.u.uAmb!.value.set(L.wamb[0], L.wamb[1], L.wamb[2])
}
export function setBiomeLook(B: Board, instant: boolean) {
  const b = B.bio
  LOOK.bio = b
  LOOK.to = lookOf(b)
  if (instant || !LOOK.cur) LOOK.cur = lookOf(b)
  SH.uCover.value.fromArray(b.cover)
  SH.uCoverCol.value.fromArray(b.coverCol)
  SH.uCoverP.value.fromArray(b.coverP)
  SH.uWat.value.fromArray(b.wat)
  SH.uWatA.value.fromArray(b.watA)
  SH.uWatB.value.fromArray(b.watB)
  SH.uWind.value = b.sway
  const f = MAT.fall.uniforms
  f.uFP!.value.fromArray(b.fall)
  f.uFA!.value.fromArray(b.fallA)
  f.uFB!.value.fromArray(b.fallB)
  setWeather(b.wx, instant)
  const m = B.mirrored,
    p = b.moonPos
  LT.moon.position.set(m ? p[2] : p[0], p[1], m ? p[0] : p[2])
  LT.moon.target.position.set(0, 0, 0)
  applyLook(LOOK.cur)
}
export function updateBiomeLook(dt: number) {
  if (!LOOK.cur) return
  const k = 1 - Math.exp(-dt * 1.6),
    a = LOOK.cur,
    b = LOOK.to
  for (const key in a) {
    const x = a[key as keyof Look],
      y = b![key as keyof Look]
    for (let i = 0; i < x.length; i++) x[i]! += (y[i]! - x[i]!) * k
  }
  applyLook(a)
  WX.fade = Math.min(1, WX.fade + dt * 0.5)
  WX.u.uFade!.value = WX.fade
}
