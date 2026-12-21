import * as THREE from 'three'
import {
  C,
  TAU,
  clamp,
  dist2,
  fbm,
  h2,
  lerp,
  makeRng,
  mixC,
  mulC,
  rr,
  smooth,
  vnoise,
} from './util'
import {
  COL,
  L_COBBLE,
  L_DIRT,
  L_PLAIN,
  L_ROCK,
  SH,
  Soup,
  _sa,
  _sb,
  _sn,
  litMaterial,
  makeDetailTextures,
  setSoupRng,
} from './gfx'
import { applyBiomePalette, biomeFor } from './biome'
import { BH, CELL, CHUNK, NCH, PATH_STEP, ROAD_HALF, genLayoutSteps } from './layout'
import { buildBridge, buildCave, buildKeep, buildPads, scatterProps } from './props'
import type {
  Biome,
  Board,
  Chunk,
  EnvLight,
  Extra,
  FallAt,
  Fire,
  Layout,
  MatSet,
  Pad,
  PathOut,
  Piece,
  Pond,
  Pt2,
  PutOpts,
  RGB,
  SoupOpts,
  Struct,
  Vec3,
  XZ,
} from './types'

type Rng = ReturnType<typeof makeRng>
type Fields = ReturnType<typeof measureFields>
type Grid = ReturnType<typeof buildGrid>

export let MAT: MatSet
export function initMaterials() {
  const tex = makeDetailTextures()
  SH.uTexA.value = tex.albedo
  SH.uTexH.value = tex.height
  const world = litMaterial('world')
  const inst = litMaterial('inst')
  const water = litMaterial('water', {
    color: new THREE.Color(0.012, 0.02, 0.03),
    roughness: 0.1,
  })
  const dark = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })
  const caster = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
  })
  const fall = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SH.uTime,
      uFP: { value: new THREE.Vector4(0, 1, 1, 0) },
      uFA: { value: new THREE.Vector3(0.022, 0.034, 0.054) },
      uFB: { value: new THREE.Vector3(0.2, 0.27, 0.38) },
    },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uTime; uniform vec4 uFP; uniform vec3 uFA; uniform vec3 uFB;
float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  float x = vUv.x, y = vUv.y, t = uTime * uFP.y;
  float edge = smoothstep(0.0, 0.14, x) * smoothstep(1.0, 0.86, x);
  if (uFP.x > 0.5 && uFP.x < 1.5) {
    float c1 = n(vec2(x * 7.0, 2.0)), c2 = n(vec2(x * 19.0 + 5.0, 7.0)), c3 = n(vec2(x * 4.0 + 1.0, y * 2.2));
    float len = 0.34 + 0.46 * c1 + 0.16 * c2, tip = smoothstep(len, len - 0.2, y);
    float rib = smoothstep(0.2, 0.8, c2 * 0.55 + n(vec2(x * 34.0, y * 1.3)) * 0.45);
    float ed = smoothstep(0.0, 0.07, x) * smoothstep(1.0, 0.93, x);
    gl_FragColor = vec4(mix(uFA, uFB, rib * (0.45 + 0.55 * c3)), ed * tip * uFP.z); return;
  }
  float s1 = n(vec2(x * 6.0, y * 5.0 - t * 2.4)), s2 = n(vec2(x * 13.0 + 3.1, y * 11.0 - t * 4.1)), s3 = n(vec2(x * 3.0 - 1.7, y * 2.2 - t * 1.3));
  float strand = smoothstep(0.34, 0.72, s1 * 0.6 + s2 * 0.4);
  float sheet = 1.0 - smoothstep(0.03, 0.3, y);
  float fade = 1.0 - smoothstep(0.4, 1.0, y);
  if (uFP.x > 1.5) {
    float body = mix(0.72 + 0.28 * s3, 1.0, sheet), crust = strand * smoothstep(0.05, 0.5, y);
    gl_FragColor = vec4(mix(uFA * (0.7 + 0.5 * s3), uFB, crust), clamp(edge * body * (1.0 - smoothstep(0.55, 1.0, y)) * uFP.z, 0.0, 1.0)); return;
  }
  float body = mix(strand * (0.55 + 0.45 * s3), 1.0, sheet);
  float foam = strand * smoothstep(0.02, 0.22, y);
  vec3 col = mix(uFA, uFB, foam * 0.85 + 0.06 * s3);
  gl_FragColor = vec4(col, clamp(edge * body * fade * (0.62 + 0.3 * foam) * uFP.z, 0.0, 1.0)); }`,
  })
  MAT = { world, inst, water, dark, caster, fall }
}

type HeightFn = (x: number, z: number) => number

/** The road centreline and the stream, with their heights. */
interface Route {
  lay: Layout
  bio: Biome
  rng: Rng
  sd: number
  n: number
  kx: number
  px: Float32Array
  pz: Float32Array
  py: Float32Array
  tx: Float32Array
  tz: Float32Array
  SP: Pt2[]
  sn: number
  swl: Float32Array
  ci0: number
  wlc: number | undefined
  keepY: number | undefined
  hBase: HeightFn
}

function* layoutSteps(seed: number): Generator<void, Layout, void> {
  let lay: Layout | null = null,
    ls = seed
  let pending = 3
  while (!lay) {
    const g = genLayoutSteps(ls)
    for (;;) {
      const r = g.next()
      if (r.done) {
        lay = r.value
        break
      }
      if (pending-- > 0) yield
    }
    ls += 101
  }
  while (pending-- > 0) yield
  return lay
}

function makeBaseHeight(RL: Biome['relief'], sd: number): HeightFn {
  return (x: number, z: number) => {
    let h =
      (fbm(x * 0.055 + sd, z * 0.055 + 3.1, sd, 3) - 0.5) * RL[0] +
      (fbm(x * 0.17 + 3, z * 0.17 + 7, sd + 5, 2) - 0.5) * RL[1] +
      0.9 * smooth(7, -13, z)
    if (RL[3]) {
      const w = x * 0.42 + z * 0.2 + (fbm(x * 0.09, z * 0.09, sd + 70, 2) - 0.5) * 5,
        r = 1 - Math.abs(Math.sin(w))
      h += RL[3] * r * r * (0.4 + 0.9 * fbm(x * 0.07 + 9, z * 0.07, sd + 71, 2))
    }
    return h
  }
}

function tracePath(P: Pt2[], n: number) {
  const px = new Float32Array(n),
    pz = new Float32Array(n),
    py = new Float32Array(n),
    tx = new Float32Array(n),
    tz = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    px[i] = P[i]![0]
    pz[i] = P[i]![1]
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1)
    const dx = px[b]! - px[a]!,
      dz = pz[b]! - pz[a]!,
      l = Math.hypot(dx, dz) || 1
    tx[i] = dx / l
    tz[i] = dz / l
  }
  return { px, pz, py, tx, tz }
}

function gradeRoad(px: Float32Array, pz: Float32Array, py: Float32Array, hBase: HeightFn) {
  const n = py.length
  const raw = new Float32Array(n)
  for (let i = 0; i < n; i++) raw[i] = hBase(px[i]!, pz[i]!) * 0.6
  let a = raw,
    b = new Float32Array(n)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      let s = 0,
        c = 0
      for (let k = -16; k <= 16; k++) {
        const j = clamp(i + k, 0, n - 1)
        s += a[j]!
        c++
      }
      b[i] = s / c
    }
    const t = a
    a = b
    b = t
  }
  py.set(a)
}

function levelStream(SP: Pt2[], hBase: HeightFn) {
  const sn = SP.length,
    swl = new Float32Array(sn)
  const wlS = hBase(SP[0]![0], SP[0]![1]) - 0.5,
    wlE = Math.min(hBase(SP[sn - 1]![0], SP[sn - 1]![1]) - 0.5, wlS - 0.3)
  let k = 0
  for (let u = 0; u < sn; u++) {
    swl[u] = lerp(wlS, wlE, u / (sn - 1))
    k = Math.min(k, hBase(SP[u]![0], SP[u]![1]) - 0.38 - swl[u]!)
  }
  for (let u = 0; u < sn; u++) swl[u]! += k
  return swl
}

/** Lifts the road so it clears the water where it crosses the stream. */
function raiseCrossing(py: Float32Array, ci0: number, wlc: number | undefined) {
  const n = py.length
  const need = Math.max(0.4, wlc! + 1.0 - py[ci0]!)
  for (let i = 0; i < n; i++) py[i]! += need * smooth(3.6, 0.7, Math.abs(i - ci0) * PATH_STEP)
}

function layRoute(lay: Layout, bio: Biome, rng: Rng, sd: number): Route {
  const RL = bio.relief
  const P = lay.pts,
    n = P.length,
    kx = lay.kx
  const { px, pz, py, tx, tz } = tracePath(P, n)

  const hBase = makeBaseHeight(RL, sd)

  gradeRoad(px, pz, py, hBase)

  const SP = lay.stream,
    sn = SP.length,
    swl = levelStream(SP, hBase)
  const ci0 = Math.round(lay.cross.s / PATH_STEP),
    wlc = swl[lay.cross.i]
  raiseCrossing(py, ci0, wlc)
  const keepY = py[n - 1]
  return { lay, bio, rng, sd, n, kx, px, pz, py, tx, tz, SP, sn, swl, ci0, wlc, keepY, hBase }
}

// distance field grid: cells per side and cell size
const DN = 145,
  DS = 0.25

/** For each grid cell, the distance and index of the nearest road and stream points. */
function measureFields({ n, px, pz, sn, SP }: Route) {
  const dRoad = new Float32Array(DN * DN),
    iRoad = new Uint16Array(DN * DN),
    dStr = new Float32Array(DN * DN),
    iStr = new Uint16Array(DN * DN)
  for (let j = 0; j < DN; j++)
    for (let i = 0; i < DN; i++) {
      const x = -BH + i * DS,
        z = -BH + j * DS
      let b = 1e9,
        bi = 0
      for (let k = 0; k < n; k++) {
        const dx = px[k]! - x,
          dz = pz[k]! - z,
          d = dx * dx + dz * dz
        if (d < b) {
          b = d
          bi = k
        }
      }
      dRoad[j * DN + i] = Math.sqrt(b)
      iRoad[j * DN + i] = bi
      b = 1e9
      bi = 0
      for (let k = 0; k < sn; k++) {
        const dx = SP[k]![0] - x,
          dz = SP[k]![1] - z,
          d = dx * dx + dz * dz
        if (d < b) {
          b = d
          bi = k
        }
      }
      dStr[j * DN + i] = Math.sqrt(b)
      iStr[j * DN + i] = bi
    }
  return { dRoad, iRoad, dStr, iStr }
}

const dfAt = (arr: Float32Array, x: number, z: number) => {
  const fx = clamp((x + BH) / DS, 0, DN - 1.001),
    fz = clamp((z + BH) / DS, 0, DN - 1.001),
    i = Math.floor(fx),
    j = Math.floor(fz),
    u = fx - i,
    v = fz - j,
    o = j * DN + i
  return (
    (arr[o]! * (1 - u) + arr[o + 1]! * u) * (1 - v) +
    (arr[o + DN]! * (1 - u) + arr[o + DN + 1]! * u) * v
  )
}

const idxAt = (arr: Uint16Array, x: number, z: number) =>
  arr[
    clamp(Math.round((z + BH) / DS), 0, DN - 1) * DN + clamp(Math.round((x + BH) / DS), 0, DN - 1)
  ]!

function placePads({ lay, py, n }: Route) {
  const pads = lay.pads.map((p) => ({ x: p.x, z: p.z, s: p.s, cov: p.cov, y: 0 }) as Pad)
  for (const p of pads) p.y0 = py[clamp(Math.round(p.s / PATH_STEP), 0, n - 1)]! + 0.05
  return pads
}

function placePonds({ bio, rng, kx, hBase }: Route, fields: Fields, pads: Pad[]) {
  const { dRoad, dStr } = fields
  const ponds: Pond[] = []
  for (let t = 0; t < 700 && ponds.length < bio.ponds; t++) {
    const r = rng.range(1.2, 2.3),
      x = rng.range(-BH + 3.4 + r, BH - 3.4 - r),
      z = rng.range(-BH + 3.4 + r, BH - 3.4 - r)
    if (dfAt(dRoad, x, z) < ROAD_HALF + 2.6 + r || dfAt(dStr, x, z) < 3.9 + r) continue
    if (x < -12 + r || z < -12 + r || (Math.abs(x - kx) < 6.5 + r && z < -8.5 + r)) continue
    if (
      pads.some((p) => Math.hypot(x - p.x, z - p.z) < 3.1 + r) ||
      ponds.some((q) => Math.hypot(x - q.x, z - q.z) < r + q.r + 3.2)
    )
      continue
    let y = 1e9
    for (let k = 0; k < 24; k++) {
      const a = (k / 12) * TAU,
        d = r + (k < 12 ? 1.3 : 2.1)
      y = Math.min(y, hBase(x + Math.cos(a) * d, z + Math.sin(a) * d))
    }
    ponds.push({ x, z, r, y: Math.min(y, hBase(x, z)) - 0.22 })
  }
  return ponds
}

const pondD = (q: Pond, x: number, z: number, sd: number) =>
  Math.hypot(x - q.x, z - q.z) * (0.82 + 0.36 * vnoise(x * 0.55 + q.x, z * 0.55 + q.z, sd + 60))

interface Site extends Route {
  fields: Fields
  pads: Pad[]
  ponds: Pond[]
}

/** The cliff height that the last ground height call added. */
interface CliffRise {
  last: number
}

/** Cuts the stream bed, its banks and the source pool. `ds` is the distance to the stream. */
function carveStream({ fields, swl, SP }: Site, h: number, x: number, z: number, ds: number) {
  const { iStr } = fields
  if (ds < 3.6) {
    const wl = swl[idxAt(iStr, x, z)]
    h = Math.max(h, lerp(h, wl! + 0.3, smooth(3.6, 2.3, ds) * smooth(0.8, 1.5, ds)))
  }
  if (ds < 2.3) h = lerp(h, swl[idxAt(iStr, x, z)]! - 0.34, smooth(2.2, 0.6, ds))
  const dsrc = Math.hypot(x - SP[0]![0], z - SP[0]![1])
  if (dsrc < 2.7) h = lerp(h, swl[0]! - 0.34, smooth(2.7, 1.2, dsrc))
  return h
}

/** Levels the ground for the road, the pads, the ponds and the keep. */
function levelGround(site: Site, h: number, x: number, z: number, ds: number) {
  const { fields, py, pads, ponds, sd, kx, keepY } = site
  const { dRoad, iRoad } = fields
  const dr = dfAt(dRoad, x, z)
  if (dr < ROAD_HALF + 3.2) {
    const w = smooth(ROAD_HALF + 3.2, ROAD_HALF + 0.4, dr) * smooth(0.9, 2.3, ds)
    h = lerp(h, py[idxAt(iRoad, x, z)]!, w)
    if (dr < ROAD_HALF - 0.15 && ds > 2.3) h -= 0.07
  }
  for (const p of pads) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < 2.7) h = lerp(h, p.y0, smooth(2.7, 1.5, d))
  }
  for (const q of ponds) {
    const d = pondD(q, x, z, sd)
    if (d < q.r + 1.5) h = lerp(h, q.y - 0.45, smooth(q.r + 1.5, q.r * 0.4, d))
  }
  const dkx = Math.max(0, Math.abs(x - kx) - 5.2),
    dkz = Math.max(0, z + 11.7),
    dk = Math.hypot(dkx, dkz)
  if (dk < 1.8) h = lerp(h, keepY!, smooth(1.8, 0.2, dk))
  return h
}

function cliffRise({ bio, kx, sd, lay }: Site, x: number, z: number) {
  const RL = bio.relief,
    zc = lay.cave.z
  const dcl = x + BH + (fbm(z * 0.23 + 1.7, x * 0.11, sd + 9, 2) - 0.5) * 2.6
  let c =
    smooth(5.0, 1.3, dcl) *
    (3.4 + 2.6 * fbm(x * 0.21, z * 0.21, sd + 11, 2) + 1.4 * smooth(4, -15, z)) *
    RL[2]
  const dbr = z + BH + (fbm(x * 0.23 + 5.1, z * 0.11, sd + 13, 2) - 0.5) * 2.4
  const c2 =
    smooth(4.4, 1.0, dbr) *
    (1.8 + 2.2 * fbm(x * 0.2 + 9, z * 0.2, sd + 15, 2)) *
    smooth(5.4, 7.6, Math.abs(x - kx)) *
    RL[2]
  c =
    Math.max(c, c2) +
    1.5 * smooth(11, 1, Math.hypot(x + BH, z + BH)) * smooth(7, 2.5, Math.min(x + BH, z + BH))
  if (c > 0.02) {
    const v = c / 1.2,
      f = Math.floor(v)
    c = (f + smooth(0.45, 0.9, v - f)) * 1.2
  }
  if (x < -12.2) c *= 1 - smooth(2.6, 1.6, Math.abs(z - zc)) * smooth(-12.2, -13.2, x)
  return c
}

function makeGroundHeight(site: Site, rise: CliffRise): HeightFn {
  const { hBase, fields } = site
  return (x: number, z: number) => {
    let h = hBase(x, z)
    const ds = dfAt(fields.dStr, x, z)
    h = carveStream(site, h, x, z, ds)
    h = levelGround(site, h, x, z, ds)
    const c = cliffRise(site, x, z)
    rise.last = c
    return h + c
  }
}

function makeChunks() {
  const chunks: Chunk[] = []
  for (let j = 0; j < NCH; j++)
    for (let i = 0; i < NCH; i++)
      chunks.push({
        i,
        j,
        soup: new Soup(),
        water: new Soup(),
        cx: -BH + (i + 0.5) * CHUNK,
        cz: -BH + (j + 0.5) * CHUNK,
        extras: [],
        kind: 'chunk',
      })
  return chunks
}

function makeChunkLookup(chunks: Chunk[]) {
  return (x: number, z: number) =>
    chunks[
      clamp(Math.floor((z + BH) / CHUNK), 0, NCH - 1) * NCH +
        clamp(Math.floor((x + BH) / CHUNK), 0, NCH - 1)
    ]
}

/** Jittered ground vertices: position, cliff rise and the unjittered height. */
function buildGrid(hAt: HeightFn, rise: CliffRise, sd: number) {
  const NV = Math.round((2 * BH) / CELL) + 1,
    CPC = Math.round(CHUNK / CELL)
  const VX = new Float32Array(NV * NV),
    VZ = new Float32Array(NV * NV),
    VY = new Float32Array(NV * NV),
    VC = new Float32Array(NV * NV),
    HG = new Float32Array(NV * NV)
  for (let j = 0; j < NV; j++)
    for (let i = 0; i < NV; i++) {
      let x = -BH + i * CELL,
        z = -BH + j * CELL
      const o = j * NV + i
      HG[o] = hAt(x, z)
      if (i % CPC !== 0) x += (h2(i, j, sd) - 0.5) * 0.26
      if (j % CPC !== 0) z += (h2(i, j, sd + 1) - 0.5) * 0.26
      VX[o] = x
      VZ[o] = z
      VY[o] = hAt(x, z)
      VC[o] = rise.last
    }
  return { NV, CPC, VX, VZ, VY, VC, HG }
}

function makeSurfaceHeight({ NV, HG }: Grid): HeightFn {
  return (x: number, z: number) => {
    const fx = clamp((x + BH) / CELL, 0, NV - 1.001),
      fz = clamp((z + BH) / CELL, 0, NV - 1.001),
      i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      v = fz - j,
      o = j * NV + i
    return (
      (HG[o]! * (1 - u) + HG[o + 1]! * u) * (1 - v) +
      (HG[o + NV]! * (1 - u) + HG[o + NV + 1]! * u) * v
    )
  }
}

interface Land extends Site {
  hAt: HeightFn
  chunks: Chunk[]
  chunkAt: (x: number, z: number) => Chunk | undefined
  grid: Grid
  heightAt: HeightFn
}

function groundColor(
  { bio, sd, fields, ponds }: Land,
  x: number,
  z: number,
  ny: number,
  cl: number,
): [RGB, number, number, number?] {
  const { dRoad, dStr } = fields
  const n1 = fbm(x * 0.3 + sd, z * 0.3, 3, 2),
    n2 = h2(Math.floor(x * 2 + 99), Math.floor(z * 2 + 99), sd + 2)
  if (cl > 0.5 || ny < 0.8) {
    let c = mixC(COL.stoneD, COL.stone, n1 * 0.9 + 0.1)
    if (ny > 0.93 && n1 > 0.5) c = mixC(c, COL.grassD, 0.4)
    return [mulC(c, 0.82 + 0.32 * n2), L_ROCK, 0.96]
  }
  let ds = dfAt(dStr, x, z)
  for (const q of ponds) ds = Math.min(ds, Math.max(0, pondD(q, x, z, sd) - q.r) + 0.55)
  const glow = bio.bankGlow ? smooth(3.0, 1.1, ds) : 0
  if (ds < 1.25)
    return [
      mixC(mulC(mixC(COL.mud, COL.earthD, n1), 0.6 + 0.25 * n2), [0.42, 0.09, 0.02], glow * 0.16),
      L_DIRT,
      glow ? 0.9 : 0.5,
      glow * 0.012,
    ]
  let c = mixC(COL.earth, COL.grass, smooth(0.4, 0.62, n1))
  c = mixC(c, COL.earthD, smooth(2.4, 0.5, dfAt(dRoad, x, z) - ROAD_HALF) * 0.55)
  return [
    mixC(mulC(c, 0.84 + 0.3 * n2), [0.42, 0.09, 0.02], glow * 0.1),
    L_DIRT,
    0.97,
    glow * 0.007,
  ]
}

function paintGround(land: Land) {
  const { chunks, grid } = land
  const { NV, CPC, VX, VZ, VY, VC } = grid
  const vtx = (o: number): Vec3 => [VX[o]!, VY[o]!, VZ[o]!]
  for (let j = 0; j < NV - 1; j++)
    for (let i = 0; i < NV - 1; i++) {
      const S = chunks[Math.floor(j / CPC) * NCH + Math.floor(i / CPC)]!.soup
      const oa = j * NV + i,
        a = vtx(oa),
        b = vtx(oa + 1),
        c = vtx(oa + NV + 1),
        d = vtx(oa + NV)
      const cl = Math.max(VC[oa]!, VC[oa + 1]!, VC[oa + NV]!, VC[oa + NV + 1]!)
      const tris =
        (i + j) & 1
          ? [
              [a, d, c],
              [a, c, b],
            ]
          : [
              [a, d, b],
              [b, d, c],
            ]
      for (const t of tris) {
        _sa.set(t[1]![0] - t[0]![0], t[1]![1] - t[0]![1], t[1]![2] - t[0]![2])
        _sb.set(t[2]![0] - t[0]![0], t[2]![1] - t[0]![1], t[2]![2] - t[0]![2])
        _sn.crossVectors(_sa, _sb).normalize()
        const m = groundColor(
          land,
          (t[0]![0] + t[1]![0] + t[2]![0]) / 3,
          (t[0]![2] + t[1]![2] + t[2]![2]) / 3,
          _sn.y,
          cl,
        )
        S.tri(t[0]!, t[1]!, t[2]!, m[0], m[1], m[2], m[3] ? { emis: m[3] } : undefined)
      }
    }
}

function facing(
  S: Soup,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  ox: number,
  oz: number,
  col: RGB,
  layer: number,
  rough: number,
  o?: SoupOpts,
) {
  _sa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  _sb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
  _sn.crossVectors(_sa, _sb)
  if (_sn.x * ox + _sn.z * oz + _sn.y * 1e-3 >= 0) S.quad(a, b, c, d, col, layer, rough, o)
  else S.quad(a, d, c, b, col, layer, rough, o)
}

interface Cliffs {
  sd: number
  bio: Biome
  SC: RGB[]
  LV: number[]
}

function makeCliffs(bio: Biome, sd: number): Cliffs {
  const SC = bio.strata.map((h) => C(h))
  const LV: number[] = []
  {
    let y = 13,
      i = 0
    while (y > -11) {
      LV.push(y)
      y -= 0.5 + 0.95 * h2(i++, 9, sd + 47)
    }
    LV.push(-99)
  }
  return { sd, bio, SC, LV }
}

function strataCol({ sd, SC }: Cliffs, k: number) {
  return k === 0
    ? mulC(COL.earthD, 1.1)
    : mulC(
        SC[(k * 3 + Math.floor(h2(k, 7, sd + 40) * 3)) % SC.length]!,
        0.8 + 0.35 * h2(k, 3, sd + 41),
      )
}

const insetBase = (y: number, k: number) =>
  y > -0.5
    ? -(k & 1) * 0.1
    : -(Math.min(1.0, (-0.5 - y) * 0.2) + (k & 1) * 0.16) + (y < -4.0 ? (-4.0 - y) * 0.6 : 0)

const inset = (y: number, k: number, t: number, sd: number) =>
  insetBase(y, k) + (vnoise(t * 0.8, k * 3.1, sd + 45) - 0.5) * 0.14

function wallReach(LV: number[], top: number, y: number) {
  const l0 = top - 0.32
  if (y >= l0) return 0
  let j = 0
  while (LV[j]! > l0 - 0.3) j++
  while (LV[j]! >= y) j++
  return 0.07 - insetBase(LV[j]! + 0.4, j + 1)
}

function wallColumn(
  cliffs: Cliffs,
  S: Soup,
  ax: number,
  az: number,
  ay: number,
  bx: number,
  bz: number,
  by: number,
  ox: number,
  oz: number,
  outer: boolean,
  t0: number,
  t1: number,
) {
  const { sd, bio, LV } = cliffs
  if (!outer) {
    facing(
      S,
      [ax, ay, az],
      [ax, -4.6, az],
      [bx, -4.6, bz],
      [bx, by, bz],
      ox,
      oz,
      mulC(COL.stoneD, 0.7),
      L_ROCK,
      1,
    )
    return
  }
  const bot = (t: number) =>
    -5.0 -
    2.2 * fbm(t * 0.45, 1.7, sd + 43, 2) -
    (h2(Math.floor(t * 2), 5, sd + 44) > 0.8 ? 1.3 : 0)
  const botA = bot(t0),
    botB = bot(t1)
  let yA = ay,
    yB = by,
    inA = 0,
    inB = 0,
    lvl = Math.min(ay, by) - 0.32,
    j = 0
  while (LV[j]! > lvl - 0.3) j++
  for (let step = 0; step < 34; step++) {
    const wob = step ? 0.2 : 0
    const loA = Math.max(lvl + wob * (vnoise(t0 * 1.3, j, sd + 46) - 0.5), botA),
      loB = Math.max(lvl + wob * (vnoise(t1 * 1.3, j, sd + 46) - 0.5), botB)
    const vk =
        bio.vein && step > 0 && j % 6 === 2
          ? smooth(0.5, 0.68, vnoise(t0 * 0.35, j * 1.7, sd + 48))
          : 0,
      vein = vk > 0.01
    const col = vein
      ? mixC(strataCol(cliffs, j + 3), [0.5, 0.11, 0.02], vk)
      : strataCol(cliffs, step === 0 ? 0 : j + 3)
    const a1: Vec3 = [ax - ox * inA, yA, az - oz * inA],
      a2: Vec3 = [ax - ox * inA, loA, az - oz * inA],
      b2: Vec3 = [bx - ox * inB, loB, bz - oz * inB],
      b1: Vec3 = [bx - ox * inB, yB, bz - oz * inB]
    const glow = {
      emis: vein ? 0.008 + 0.075 * vk : 0.03 * smooth(-7.5, -1, (loA + yA) * 0.5) + 0.008,
    }
    if (yA - loA > 0.01 || yB - loB > 0.01)
      facing(S, a1, a2, b2, b1, ox, oz, col, step === 0 ? L_DIRT : L_ROCK, 0.97, glow)
    if (lvl <= botA && lvl <= botB) break
    const nl = LV[j++],
      nA = inset(nl! + 0.4, j, t0, sd),
      nB = inset(nl! + 0.4, j, t1, sd)
    const l1: Vec3 = [ax - ox * nA, loA, az - oz * nA],
      l2: Vec3 = [bx - ox * nB, loB, bz - oz * nB]
    S.quad(a2, l1, l2, b2, mulC(col, 1.3), L_ROCK, 0.97, glow)
    S.quad(a2, b2, l2, l1, mulC(col, 0.45), L_ROCK, 0.97)
    yA = loA
    yB = loB
    inA = nA
    inB = nB
    lvl = nl!
  }
}

/** The walls down the board edge and the rock that hangs under one chunk. */
function buildChunkWalls({ grid }: Land, cliffs: Cliffs, ch: Chunk) {
  const { NV, CPC, VX, VZ, VY } = grid
  const S = ch.soup,
    i0 = ch.i * CPC,
    j0 = ch.j * CPC
  for (let k = 0; k < CPC; k++) {
    let o1 = j0 * NV + i0 + k,
      o2 = o1 + 1
    wallColumn(
      cliffs,
      S,
      VX[o1]!,
      VZ[o1]!,
      VY[o1]!,
      VX[o2]!,
      VZ[o2]!,
      VY[o2]!,
      0,
      -1,
      ch.j === 0,
      VX[o1]!,
      VX[o2]!,
    )
    o1 = (j0 + CPC) * NV + i0 + k
    o2 = o1 + 1
    wallColumn(
      cliffs,
      S,
      VX[o1]!,
      VZ[o1]!,
      VY[o1]!,
      VX[o2]!,
      VZ[o2]!,
      VY[o2]!,
      0,
      1,
      ch.j === NCH - 1,
      VX[o1]! + 50,
      VX[o2]! + 50,
    )
    o1 = (j0 + k) * NV + i0
    o2 = o1 + NV
    wallColumn(
      cliffs,
      S,
      VX[o1]!,
      VZ[o1]!,
      VY[o1]!,
      VX[o2]!,
      VZ[o2]!,
      VY[o2]!,
      -1,
      0,
      ch.i === 0,
      VZ[o1]! + 100,
      VZ[o2]! + 100,
    )
    o1 = (j0 + k) * NV + i0 + CPC
    o2 = o1 + NV
    wallColumn(
      cliffs,
      S,
      VX[o1]!,
      VZ[o1]!,
      VY[o1]!,
      VX[o2]!,
      VZ[o2]!,
      VY[o2]!,
      1,
      0,
      ch.i === NCH - 1,
      VZ[o1]! + 150,
      VZ[o2]! + 150,
    )
  }
  const inx = (ch.i === 0 ? 2.1 : 0) - (ch.i === NCH - 1 ? 2.1 : 0),
    inz = (ch.j === 0 ? 2.1 : 0) - (ch.j === NCH - 1 ? 2.1 : 0),
    edge = inx || inz
  S.rock(edge ? 2.3 : 3.3, ch.cx + inx, edge ? -6.4 : -4.8, ch.cz + inz, mulC(COL.stoneD, 0.7), {
    sq: edge ? 0.9 : 0.62,
    d: 1,
    jit: 0.1,
  })
}

const OFF = [-1.62, -1.25, -0.85, -0.45, 0, 0.45, 0.85, 1.25, 1.62]

function roadVert(
  { n, sd, px, pz, py, tx, tz, ci0, heightAt }: Land,
  i: number,
  k: number,
  ext: number,
): [number, number, number, RGB, number] {
  const off = OFF[k],
    s = i * PATH_STEP,
    wj = Math.abs(off!) > 1.3 ? 1 + (fbm(s * 0.5, k, sd + 20, 2) - 0.5) * 0.28 : 1
  const ii = clamp(i, 0, n - 1),
    x = px[ii]! + tx[ii]! * ext - tz[ii]! * off! * wj,
    z = pz[ii]! + tz[ii]! * ext + tx[ii]! * off! * wj
  const onBridge = Math.abs(i - ci0) * PATH_STEP < 3.0
  let y = py[ii]! + 0.035 * (1 - (off! / 1.25) * (off! / 1.25))
  const nz = fbm(x * 0.45, z * 0.45, sd + 21, 2)
  let c = mulC(COL.road, 0.78 + 0.42 * nz),
    rough = 0.6
  const rut =
    Math.abs(Math.abs(off!) - 0.62) < 0.3
      ? smooth(0.38, 0.62, fbm(s * 0.22, off! > 0 ? 3 : 9, sd + 23, 2))
      : 0
  c = mixC(c, COL.roadD, rut * 0.75)
  y -= rut * 0.025
  const mud = onBridge ? 0 : smooth(0.57, 0.7, fbm(x * 0.3 + 7, z * 0.3, sd + 25, 2))
  c = mixC(c, COL.mud, mud * 0.85)
  rough = lerp(rough, 0.3, mud) - rut * 0.12
  if (Math.abs(off!) > 1.3) {
    c = mixC(c, COL.earth, 0.8)
    rough = 0.95
    y = onBridge ? py[ii]! - 0.04 : heightAt(x, z) + 0.012
  }
  return [x, y, z, c, rough]
}

function buildRoad(land: Land) {
  const { n, chunkAt } = land
  const rows: number[] = []
  for (let i = 0; i < n; i += 2) rows.push(i)
  if (rows[rows.length - 1] !== n - 1) rows.push(n - 1)
  const rv = rows.map((i) => OFF.map((_, k) => roadVert(land, i, k, 0)))
  rv.push(OFF.map((_, k) => roadVert(land, n - 1, k, 1.3)))
  for (let r = 0; r < rv.length - 1; r++)
    for (let k = 0; k < OFF.length - 1; k++) {
      const a = rv[r]![k],
        b = rv[r]![k + 1],
        c = rv[r + 1]![k + 1],
        d = rv[r + 1]![k]
      const S = chunkAt((a![0] + c![0]) / 2, (a![2] + c![2]) / 2)!.soup
      for (const v of [a, b, c, a, c, d])
        S.v(
          v![0],
          v![1],
          v![2],
          0,
          1,
          0,
          v![3][0],
          v![3][1],
          v![3][2],
          v![0] * 0.25,
          v![2] * 0.25,
          L_COBBLE,
          v![4],
        )
    }
}

function crackRoad({ rng, n, ci0, px, pz, py, tx, tz, chunkAt }: Land) {
  for (let q = 0; q < 16; q++) {
    const i = rng.int(20, n - 20)
    if (Math.abs(i - ci0) * PATH_STEP < 4) continue
    let x = px[i]! - tz[i]! * rng.range(-0.9, 0.9),
      z = pz[i]! + tx[i]! * rng.range(-0.9, 0.9),
      a = rng.range(0, TAU)
    const y = py[i]! + 0.045,
      S = chunkAt(x, z)!.soup
    for (let sgm = 0; sgm < rng.int(3, 6); sgm++) {
      a += rng.range(-0.9, 0.9)
      const l = rng.range(0.18, 0.4),
        x2 = x + Math.cos(a) * l,
        z2 = z + Math.sin(a) * l,
        wx = -Math.sin(a) * 0.028,
        wz = Math.cos(a) * 0.028
      const col = mulC(COL.black, 2.2)
      S.quad(
        [x - wx, y, z - wz],
        [x + wx, y, z + wz],
        [x2 + wx, y, z2 + wz],
        [x2 - wx, y, z2 - wz],
        col,
        L_PLAIN,
        1,
      )
      S.quad(
        [x - wx, y, z - wz],
        [x2 - wx, y, z2 - wz],
        [x2 + wx, y, z2 + wz],
        [x + wx, y, z + wz],
        col,
        L_PLAIN,
        1,
      )
      x = x2
      z = z2
    }
  }
}

function waterV(
  S: Soup,
  x: number,
  y: number,
  z: number,
  u: number,
  w: number,
  flow: number,
  rough: number,
) {
  S.v(x, y, z, 0, 1, 0, 1, 1, 1, u, w, 0, rough, flow, 0)
}

function addPuddles({ bio, rng, sd, n, ci0, px, pz, py, tx, tz, chunkAt }: Land) {
  for (let q = 0, made = 0; q < 60 && made < bio.puddles; q++) {
    const i = rng.int(18, n - 14)
    if (Math.abs(i - ci0) * PATH_STEP < 4.5) continue
    const off = rng.sign() * rng.range(0.25, 0.78),
      cx = px[i]! - tz[i]! * off,
      cz = pz[i]! + tx[i]! * off,
      r = rng.range(0.36, 0.78),
      y = py[i]! + 0.042,
      ph = rng() * 9,
      el = rng.range(0.6, 1),
      ang = Math.atan2(tz[i]!, tx[i]!)
    const ring: Pt2[] = []
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU,
        rr2 = r * (0.72 + 0.5 * vnoise(Math.cos(a) * 1.4 + ph, Math.sin(a) * 1.4, sd))
      const lx = Math.cos(a) * rr2,
        lz = Math.sin(a) * rr2 * el
      ring.push([
        cx + lx * Math.cos(ang) - lz * Math.sin(ang),
        cz + lx * Math.sin(ang) + lz * Math.cos(ang),
      ])
    }
    const ch = chunkAt(cx, cz),
      mudc = mulC(COL.mud, 0.55)
    for (let k = 0; k < 11; k++) {
      const p = ring[k],
        q2 = ring[(k + 1) % 11]
      waterV(ch!.water, cx, y, cz, cx, cz, 0, 0.16)
      waterV(ch!.water, q2![0], y, q2![1], q2![0], q2![1], 0, 0.16)
      waterV(ch!.water, p![0], y, p![1], p![0], p![1], 0, 0.16)
      const e = 1.28,
        m1: Vec3 = [cx + (p![0] - cx) * e, y - 0.006, cz + (p![1] - cz) * e],
        m2: Vec3 = [cx + (q2![0] - cx) * e, y - 0.006, cz + (q2![1] - cz) * e]
      for (const v of [[cx, y - 0.006, cz], m2, m1])
        ch!.soup.v(
          v[0]!,
          v[1]!,
          v[2]!,
          0,
          1,
          0,
          mudc[0],
          mudc[1],
          mudc[2],
          v[0]! * 0.25,
          v[2]! * 0.25,
          L_COBBLE,
          0.28,
        )
    }
    made++
  }
}

function fillPonds({ ponds, chunkAt }: Land) {
  for (const q of ponds) {
    const R2 = q.r + 0.5,
      x0 = Math.floor(q.x - R2),
      x1 = Math.ceil(q.x + R2),
      z0 = Math.floor(q.z - R2),
      z1 = Math.ceil(q.z + R2)
    for (let z = z0; z < z1; z++)
      for (let x = x0; x < x1; x++) {
        if (Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) > R2 + 0.8) continue
        const S = chunkAt(x + 0.5, z + 0.5)!.water
        for (const [dx, dz] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [0, 0],
          [1, 1],
          [1, 0],
        ])
          waterV(S, x + dx!, q.y, z + dz!, (x + dx!) * 0.8, (z + dz!) * 0.8, 0.02, 0.14)
      }
  }
}

/** Glowing cracks in the ground. */
function addEmberCracks({ rng, fields, chunkAt, hAt, heightAt }: Land) {
  const { dRoad, dStr } = fields
  for (let q = 0; q < 46; q++) {
    let x = rng.range(-BH + 1.5, BH - 1.5),
      z = rng.range(-BH + 1.5, BH - 1.5),
      a = rng.range(0, TAU)
    if (
      dfAt(dRoad, x, z) < ROAD_HALF + 0.6 ||
      dfAt(dStr, x, z) < 1.4 ||
      dfAt(dStr, x, z) > 9 ||
      Math.abs(hAt(x + 0.6, z) - hAt(x - 0.6, z)) > 0.3
    )
      continue
    for (let sgm = 0, m = rng.int(4, 8); sgm < m; sgm++) {
      a += rng.range(-0.8, 0.8)
      const l = rng.range(0.25, 0.6),
        x2 = x + Math.cos(a) * l,
        z2 = z + Math.sin(a) * l,
        wd = rng.range(0.02, 0.05),
        wx = -Math.sin(a) * wd,
        wz = Math.cos(a) * wd
      if (Math.abs(x2) > BH - 0.6 || Math.abs(z2) > BH - 0.6) break
      const y1 = heightAt(x, z) + 0.03,
        y2 = heightAt(x2, z2) + 0.03,
        S = chunkAt(x, z)!.soup,
        o = { emis: rng.range(0.12, 0.3) },
        col: RGB = [0.75, 0.2, 0.03]
      S.quad(
        [x - wx, y1, z - wz],
        [x + wx, y1, z + wz],
        [x2 + wx, y2, z2 + wz],
        [x2 - wx, y2, z2 - wz],
        col,
        L_PLAIN,
        1,
        o,
      )
      S.quad(
        [x - wx, y1, z - wz],
        [x2 - wx, y2, z2 - wz],
        [x2 + wx, y2, z2 + wz],
        [x + wx, y1, z + wz],
        col,
        L_PLAIN,
        1,
        o,
      )
      x = x2
      z = z2
    }
  }
}

/** Position, water level, half width across (x, z), distance along and width. */
type StreamRow = [number, number, number, number, number, number, number]

/** Lays the stream water out to the board edge and returns the row at the edge. */
function streamRibbon({ SP, sn, swl, chunkAt }: Land) {
  let last = sn - 1
  for (let u = 1; u < sn; u++)
    if (Math.abs(SP[u]![0]) > BH || Math.abs(SP[u]![1]) > BH) {
      last = u
      break
    }
  const sv: StreamRow[] = []
  for (let u = 0; u <= last; u++) {
    let x = SP[u]![0],
      z = SP[u]![1]
    if (u === last) {
      const a = SP[u - 1],
        t =
          Math.abs(x) > BH
            ? (BH - Math.abs(a![0])) / (Math.abs(x) - Math.abs(a![0]))
            : (BH - Math.abs(a![1])) / (Math.abs(z) - Math.abs(a![1]))
      x = a![0] + (x - a![0]) * t
      z = a![1] + (z - a![1]) * t
    }
    const a = SP[Math.max(0, u - 1)],
      b = SP[Math.min(sn - 1, u + 1)],
      dx = b![0] - a![0],
      dz = b![1] - a![1],
      l = Math.hypot(dx, dz) || 1
    const w = 0.72 + 0.12 * Math.sin(u * 0.7) + 0.9 * smooth(3, 0, u * 0.5)
    sv.push([x, swl[u]!, z, (-dz / l) * w, (dx / l) * w, u * 0.5, w])
  }
  for (let u = 0; u < sv.length - 1; u++) {
    const a = sv[u],
      b = sv[u + 1],
      S = chunkAt((a![0]! + b![0]!) / 2, (a![2]! + b![2]!) / 2)!.water
    const q = [
      [a![0]! - a![3]!, a![1], a![2]! - a![4]!, -a![6]!, a![5]],
      [a![0]! + a![3]!, a![1], a![2]! + a![4]!, a![6], a![5]],
      [b![0]! + b![3]!, b![1], b![2]! + b![4]!, b![6], b![5]],
      [b![0]! - b![3]!, b![1], b![2]! - b![4]!, -b![6]!, b![5]],
    ]
    for (const k of [0, 1, 2, 0, 2, 3])
      waterV(S, q[k]![0]!, q[k]![1]!, q[k]![2]!, q[k]![3]!, q[k]![4]!, 1.25, 0.24)
  }
  return sv[sv.length - 1]
}

/** The stream bed, rocks and water lip where the stream falls off the board. */
function buildFallMouth({ rng, chunkAt }: Land, { LV }: Cliffs, e: StreamRow | undefined): FallAt {
  const ox = Math.abs(e![0]!) > BH - 0.01 ? Math.sign(e![0]!) : 0,
    oz = ox ? 0 : Math.sign(e![2]!)
  const bed = e![1]! - 0.3,
    top = bed + 0.5,
    ax = Math.abs(oz),
    az = Math.abs(ox),
    w = e![6]
  let ext = 0.4
  for (let d = 0; d <= 1.0; d += 0.1) ext = Math.max(ext, wallReach(LV, top, bed - d) + 0.22)
  ext = Math.min(ext, 0.95)
  let v0 = 1.45
  for (let r = 1; r <= 28; r++) {
    const tau = (1.6 * r) / 28
    v0 = Math.max(v0, (wallReach(LV, top, e![1]! - 4.5 * tau * tau) + 0.38 - ext) / tau)
  }
  v0 = Math.min(v0, 3.2)
  const S = chunkAt(e![0]! - ox * 0.5, e![2]! - oz * 0.5),
    rc = () => mulC(mixC(COL.stoneD, COL.stone, rng()), 0.9)
  const at = (o: number, a: number, y: number): Vec3 => [
    e![0]! + ox * o + ax * a,
    y,
    e![2]! + oz * o + az * a,
  ]
  {
    const c = at((ext - 0.5) / 2, 0, bed - 0.26)
    S!.soup.box(
      ox ? ext + 0.5 : w! * 2 + 1.1,
      0.5,
      ox ? w! * 2 + 1.1 : ext + 0.5,
      c[0],
      c[1],
      c[2],
      rc(),
      { l: L_ROCK, jit: 0.04 },
    )
  }
  {
    const c = at(ext * 0.15, 0, bed - 0.6)
    S!.soup.rock(w! * 0.6 + 0.15, c[0], c[1], c[2], rc(), { sq: 0.55 })
  }
  for (const sd2 of [-1, 1])
    for (const [o, r, dy] of [
      [ext * 0.1, 0.44, 0.1],
      [ext * 0.62, 0.32, 0.02],
    ]) {
      const c = at(o!, sd2 * (w! + 0.34), e![1]! + dy!)
      S!.soup.rock(r!, c[0], c[1], c[2], rc(), { sq: 0.72 })
    }
  {
    const a0: Vec3 = [e![0]! - e![3]!, e![1]!, e![2]! - e![4]!],
      a1: Vec3 = [e![0]! + e![3]!, e![1]!, e![2]! + e![4]!],
      sg = e![3]! * ax + e![4]! * az >= 0 ? 1 : -1,
      b0 = at(ext + 0.06, -sg * w!, e![1]!),
      b1 = at(ext + 0.06, sg * w!, e![1]!),
      u1 = e![5]! + (ext + 0.06)
    const q: [Vec3, number, number][] = [
      [a0, -w!, e![5]!],
      [a1, w!, e![5]!],
      [b1, w, u1],
      [b0, -w!, u1],
    ]
    for (const k of [0, 1, 2, 0, 2, 3])
      waterV(S!.water, q[k]![0]![0], q[k]![0]![1], q[k]![0]![2], q[k]![1], q[k]![2], 1.25, 0.24)
  }
  return { x: e![0]!, y: e![1]!, z: e![2]!, ox, oz, w, ext, v0 }
}

function assembleBoard(seed: number, index: number, land: Land, fallAt: FallAt | null): Board {
  const { lay, bio, rng, sd, n, kx, px, pz, py, tx, tz, SP, swl, ci0, wlc, keepY } = land
  const { fields, pads, ponds, hAt, heightAt, chunks, chunkAt } = land
  const { dRoad, dStr } = fields
  const L = lay.L,
    zc = lay.cave.z
  const structs: Struct[] = []
  const fires: Fire[] = [],
    glows: XZ[] = []
  const B = {
    seed,
    index,
    lay,
    L,
    n,
    px,
    pz,
    py,
    tx,
    tz,
    pads,
    kx,
    zc,
    keepY,
    heightAt,
    hAt,
    chunks,
    structs,
    fires,
    glows,
    chunkAt,
    rng,
    sd,
    bio,
    ponds,
    env: [] as EnvLight[],
    dRoadAt: (x: number, z: number) => dfAt(dRoad, x, z),
    dStrAt: (x: number, z: number) => dfAt(dStr, x, z),
    cross: lay.cross,
    ci0,
    wlc,
    swl,
    SP,
    fallAt,
    mirrored: index % 2 === 1,
    put(T: Soup, x: number, z: number, o: PutOpts = {}) {
      const y = o.y === undefined ? heightAt(x, z) + (o.dy || 0) : o.y
      chunkAt(x, z)!.soup.merge(T, {
        p: [x, y, z],
        ry: o.ry || 0,
        r: o.r,
        s: o.s,
        tint: o.tint,
        ao: o.ao === undefined ? [0, 0.55, 0.6] : o.ao,
      })
    },
  } as Board
  return B
}

export function* buildBoardSteps(seed: number, index: number): Generator<void, Board, void> {
  const lay = yield* layoutSteps(seed)
  const bio = biomeFor(index)!
  applyBiomePalette(bio)
  const rng = makeRng(seed * 9176 + 11)
  setSoupRng(makeRng(seed * 131 + 5))
  const sd = (seed * 53) % 997
  yield
  const route = layRoute(lay, bio, rng, sd)

  yield
  const fields = measureFields(route)

  yield
  const pads = placePads(route)

  const ponds = placePonds(route, fields, pads)
  const site: Site = { ...route, fields, pads, ponds }
  const rise: CliffRise = { last: 0 }
  const hAt = makeGroundHeight(site, rise)

  yield
  const chunks = makeChunks()
  const chunkAt = makeChunkLookup(chunks)

  const grid = buildGrid(hAt, rise, sd)
  const heightAt = makeSurfaceHeight(grid)
  const land: Land = { ...site, hAt, chunks, chunkAt, grid, heightAt }
  yield
  paintGround(land)
  const cliffs = makeCliffs(bio, sd)
  yield
  for (const ch of chunks) buildChunkWalls(land, cliffs, ch)

  yield
  buildRoad(land)
  yield
  crackRoad(land)
  addPuddles(land)
  fillPonds(land)
  if (bio.key === 'ember') addEmberCracks(land)
  const fallAt = buildFallMouth(land, cliffs, streamRibbon(land))

  yield
  const B = assembleBoard(seed, index, land, fallAt)
  buildBridge(B)
  buildPads(B)
  yield
  buildKeep(B)
  buildCave(B)
  yield
  scatterProps(B)
  yield
  finalizeBoard(B)
  return B
}

export const BOARD_STEPS = [
  'layout',
  'roads',
  'streams',
  'paths',
  'slopes',
  'fields',
  'ponds',
  'heights',
  'ground',
  'cliffs',
  'roadbed',
  'details',
  'bridge',
  'keep',
  'props',
  'finish',
]

export function buildBoard(seed: number, index: number) {
  const g = buildBoardSteps(seed, index)
  for (;;) {
    const r = g.next()
    if (r.done) return r.value
  }
}

export function pathAt(B: Board, s: number, out: PathOut) {
  const f = clamp(s / PATH_STEP, 0, B.n - 1.0001),
    i = Math.floor(f),
    t = f - i
  out.x = lerp(B.px[i]!, B.px[i + 1]!, t)
  out.z = lerp(B.pz[i]!, B.pz[i + 1]!, t)
  out.y = lerp(B.py[i]!, B.py[i + 1]!, t)
  out.tx = lerp(B.tx[i]!, B.tx[i + 1]!, t)
  out.tz = lerp(B.tz[i]!, B.tz[i + 1]!, t)
  return out
}

export function pathNear(B: Board, x: number, z: number, s0: number, win = 14) {
  const i0 = clamp(Math.round(s0 / PATH_STEP), 0, B.n - 1)
  let best = 1e9,
    bi = i0
  for (let i = Math.max(0, i0 - win); i <= Math.min(B.n - 1, i0 + win); i++) {
    const d = dist2(x, z, B.px[i]!, B.pz[i]!)
    if (d < best) {
      best = d
      bi = i
    }
  }
  let s = bi * PATH_STEP
  const txx = B.tx[bi],
    tzz = B.tz[bi],
    along = (x - B.px[bi]!) * txx! + (z - B.pz[bi]!) * tzz!
  s = clamp(s + clamp(along, -PATH_STEP, PATH_STEP), 0, B.L)
  const lat = -(x - B.px[bi]!) * tzz! + (z - B.pz[bi]!) * txx!
  return { s, lat, i: bi }
}

/** Records the highest point near each half unit cell, for `B.topAt`. */
function indexTops(B: Board, mir: boolean) {
  const TN = 72,
    raw = new Float32Array(TN * TN).fill(-99),
    top = new Float32Array(TN * TN)
  const mark = (S: Soup) => {
    const P = S.P
    for (let i = 0; i < P.length; i += 3) {
      const ix = Math.floor((P[i]! + BH) * 2),
        iz = Math.floor((P[i + 2]! + BH) * 2)
      if (ix < 0 || iz < 0 || ix >= TN || iz >= TN) continue
      const o = iz * TN + ix
      if (P[i + 1]! > raw[o]!) raw[o] = P[i + 1]!
    }
  }
  for (const ch of B.chunks) mark(ch.soup)
  for (const st of B.structs) mark(st.soup)
  for (let z = 0; z < TN; z++)
    for (let x = 0; x < TN; x++) {
      let m = -99
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx,
            zz = z + dz
          if (xx >= 0 && zz >= 0 && xx < TN && zz < TN && raw[zz * TN + xx]! > m)
            m = raw[zz * TN + xx]!
        }
      top[z * TN + x] = m
    }
  B.topAt = (x: number, z: number) => {
    if (mir) {
      const t = x
      x = z
      z = t
    }
    return top[
      clamp(Math.floor((z + BH) * 2), 0, TN - 1) * TN + clamp(Math.floor((x + BH) * 2), 0, TN - 1)
    ]!
  }
}

/** Turns a soup into a mesh centred on (cx, cy, cz) and adds it to the board. */
function makePiece(
  B: Board,
  mir: boolean,
  soup: Soup,
  cx: number,
  cy: number,
  cz: number,
  kind: string,
  water: Soup | null,
  extras: Extra[] | undefined,
): Piece {
  if (mir) {
    soup.mirrorXZ()
    if (water) water.mirrorXZ()
    const t = cx
    cx = cz
    cz = t
  }
  const P = soup.P
  for (let i = 0; i < P.length; i += 3) {
    P[i]! -= cx
    P[i + 1]! -= cy
    P[i + 2]! -= cz
  }
  const mesh = new THREE.Mesh(soup.build(), MAT.world)
  mesh.castShadow = kind !== 'beaconTower' && kind !== 'keep'
  mesh.receiveShadow = true
  mesh.position.set(cx, cy, cz)
  if (water && water.verts) {
    const W = water.P
    for (let i = 0; i < W.length; i += 3) {
      W[i]! -= cx
      W[i + 1]! -= cy
      W[i + 2]! -= cz
    }
    const wm = new THREE.Mesh(water.build(), MAT.water)
    wm.receiveShadow = true
    mesh.add(wm)
  }
  for (const ex of extras || []) {
    if (mir) ex.soup.mirrorXZ()
    const E = ex.soup.P
    for (let i = 0; i < E.length; i += 3) {
      E[i]! -= cx
      E[i + 1]! -= cy
      E[i + 2]! -= cz
    }
    const em = new THREE.Mesh(ex.soup.build(), ex.mat)
    em.renderOrder = ex.order || 0
    mesh.add(em)
  }
  B.group.add(mesh)
  const piece = {
    mesh,
    cx,
    cy,
    cz,
    kind,
    t: 0,
    delay: 0,
    spin: new THREE.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)),
  }
  B.pieces.push(piece)
  return piece
}

/** One merged mesh of the ground, which casts its shadow while the board stands still. */
function buildShadowCaster(B: Board, mir: boolean) {
  let n = 0
  for (const ch of B.chunks) n += ch.soup.P.length
  const P = new Float32Array(n)
  let o = 0
  for (const ch of B.chunks) {
    const sp = ch.soup.P,
      ss = ch.soup.S
    for (let i = 0; i < sp.length; i += 9) {
      if (Math.max(sp[i + 1]!, sp[i + 4]!, sp[i + 7]!) < -1.3) continue
      const v = (i / 3) * 4
      if (ss[v] === L_PLAIN && Math.max(ss[v + 2]!, ss[v + 6]!, ss[v + 10]!) >= 0.6) continue
      if (mir) {
        for (const k of [0, 2, 1]) {
          P[o++] = sp[i + k * 3 + 2]!
          P[o++] = sp[i + k * 3 + 1]!
          P[o++] = sp[i + k * 3]!
        }
      } else {
        for (let k = 0; k < 9; k++) P[o++] = sp[i + k]!
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P.subarray(0, o), 3))
  g.computeBoundingSphere()
  B.casterTris = o / 9
  B.casterAll = n / 9
  B.caster = new THREE.Mesh(g, MAT.caster)
  B.caster.castShadow = true
  B.caster.frustumCulled = false
  B.group.add(B.caster)
}

function swapXZ(o: XZ) {
  const t = o.x
  o.x = o.z
  o.z = t
}

function mirrorBoard(B: Board) {
  const sa = (a: Float32Array, b: Float32Array) => {
    for (let i = 0; i < a.length; i++) {
      const t = a[i]
      a[i] = b[i]!
      b[i] = t!
    }
  }
  sa(B.px, B.pz)
  sa(B.tx, B.tz)
  for (const p of B.pads) swapXZ(p)
  for (const f of B.fires) swapXZ(f)
  for (const g of B.glows) swapXZ(g)
  for (const q of B.ponds) swapXZ(q)
  for (const e of B.env) swapXZ(e)
  swapXZ(B.beacon)
  swapXZ(B.gate)
  swapXZ(B.cave)
  if (B.fallAt) {
    swapXZ(B.fallAt)
    const t = B.fallAt.ox
    B.fallAt.ox = B.fallAt.oz
    B.fallAt.oz = t
  }
  const h0 = B.heightAt
  B.heightAt = (x: number, z: number) => h0(z, x)
  const d0 = B.dRoadAt
  B.dRoadAt = (x: number, z: number) => d0(z, x)
  for (const sp of B.SP) {
    const t = sp[0]
    sp[0] = sp[1]
    sp[1] = t
  }
  B.cross = Object.assign({}, B.cross, { x: B.cross.z, z: B.cross.x })
}

function hangWaterfall(B: Board, f: FallAt) {
  const ex = -f.oz,
    ez = f.ox,
    w = f.w * 1.05,
    pc = B.pieces.reduce(
      (a, b) =>
        b.kind === 'chunk' && dist2(b.cx, b.cz, f.x, f.z) < dist2(a!.cx, a!.cz, f.x, f.z) ? b : a,
      B.pieces[0],
    )
  const NR = 14,
    pos = [],
    uv = [],
    idx = []
  for (let r = 0; r <= NR; r++) {
    const v = r / NR,
      tau = 1.3 * v,
      out = f.ext + f.v0 * tau,
      dy = -4.5 * tau * tau,
      ww = w * (1 + 0.35 * v)
    for (const sd of [-1, 1]) {
      pos.push(
        f.x + f.ox * out + ex * ww * sd - pc!.cx,
        f.y + dy - pc!.cy,
        f.z + f.oz * out + ez * ww * sd - pc!.cz,
      )
      uv.push(sd * 0.5 + 0.5, v)
    }
  }
  for (let i = 0; i < NR; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  const fm = new THREE.Mesh(g, MAT.fall)
  fm.renderOrder = 2
  pc!.mesh.add(fm)
}

/** A smoothed copy of the path, in `B.ax` and `B.az`. */
function smoothPath(B: Board) {
  const n = B.n,
    W = 14
  B.ax = new Float32Array(n)
  B.az = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const w = Math.min(W, i, n - 1 - i)
    let sx = 0,
      sz = 0
    for (let k = -w; k <= w; k++) {
      sx += B.px[i + k]!
      sz += B.pz[i + k]!
    }
    B.ax[i] = sx / (2 * w + 1)
    B.az[i] = sz / (2 * w + 1)
  }
}

function seatPads(B: Board) {
  for (const p of B.pads) {
    p.y = p.y0 + 0.29
    p.tower = null
    p.face = 0
    const q = pathNear(B, p.x, p.z, p.s, 30)
    p.s = q.s
    p.face = Math.atan2(B.px[q.i]! - p.x, B.pz[q.i]! - p.z)
  }
}

function finalizeBoard(B: Board) {
  const mir = B.mirrored
  B.pieces = []
  B.group = new THREE.Group()
  indexTops(B, mir)
  buildShadowCaster(B, mir)
  for (const ch of B.chunks)
    makePiece(B, mir, ch.soup, ch.cx, 0, ch.cz, 'chunk', ch.water, ch.extras)
  for (const st of B.structs)
    makePiece(B, mir, st.soup, st.cx, st.cy, st.cz, st.kind, null, st.extras)
  if (mir) mirrorBoard(B)
  if (B.fallAt) hangWaterfall(B, B.fallAt)
  smoothPath(B)
  seatPads(B)
  B.soupsDone = true
  setBoardCasting(B, false)
  B.chunks.forEach((c) => {
    c.soup = c.water = null!
  })
  B.structs.forEach((s) => {
    s.soup = null!
  })
}

export function setBoardCasting(B: Board, moving: boolean) {
  B.caster.visible = !moving
  for (const p of B.pieces) if (p.kind === 'chunk' || p.kind === 'cave') p.mesh.castShadow = moving
}

export function disposeBoard(B: Board) {
  B.group.traverse((o) => {
    if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose()
  })
  if (B.group.parent) B.group.parent.remove(B.group)
}
