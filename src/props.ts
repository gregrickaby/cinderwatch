import * as THREE from 'three'
import { C, HPI, PI, TAU, clamp, dist2, lerp, mixC, mulC } from './util'
import {
  COL,
  L_BONE,
  L_CLOTH,
  L_DIRT,
  L_MASON,
  L_METAL,
  L_PLAIN,
  L_ROCK,
  L_SLATE,
  L_WOOD,
  Soup,
  WHITE,
  gCyl,
  gTorus,
} from './gfx'
import { BH, PATH_STEP, ROAD_HALF } from './layout'
import { MAT } from './terrain'
import type {
  Board,
  ClothOpts,
  DressCtx,
  DropOpts,
  PropFns,
  Pt2,
  RGB,
  Rng,
  SoupOpts,
  TreeOpts,
  Vec3,
} from './types'
export const BIOME_DRESS: Record<string, (c: DressCtx) => void> = {}

const _segq = new THREE.Quaternion()
export const _segd = new THREE.Vector3(),
  _upv = new THREE.Vector3(0, 1, 0)
Soup.prototype.seg = function (a, b, r0, r1, c, o = {}) {
  _segd.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = _segd.length()
  if (len < 1e-5) return this
  _segd.multiplyScalar(1 / len)
  _segq.setFromUnitVectors(_upv, _segd)
  o.q = _segq
  o.s = [r0, len, r0]
  o.p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  o.c = c
  return this.add(gCyl(o.n || 6, Math.round(clamp(r1 / r0, 0, 2.5) * 10) / 10), o)
}

export function clothPanel(S: Soup, o: ClothOpts) {
  const nx = o.nx || 4,
    ny = o.ny || 6,
    rng = o.rng,
    sway = o.sway === undefined ? 0.8 : o.sway
  const yAt = (j: number) => o.yTop - (o.len * j) / ny,
    sw = (j: number) => Math.pow(j / ny, 1.3) * sway
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (j >= ny - 2 && rng() < (o.rag === undefined ? 0.4 : o.rag)) continue
      if (j === ny - 1 && i & 1) continue
      const xa = lerp(o.x0, o.x1, i / nx),
        xb = lerp(o.x0, o.x1, (i + 1) / nx)
      const emblem = o.col2 && i >= 1 && i < nx - 1 && j >= 1 && j <= 2
      const c = mulC(emblem ? o.col2! : o.col, 0.78 + 0.3 * rng())
      const q: Vec3[] = [
        [xa, yAt(j), sw(j)],
        [xb, yAt(j), sw(j)],
        [xb, yAt(j + 1), sw(j + 1)],
        [xa, yAt(j + 1), sw(j + 1)],
      ]
      for (const [order, nz] of [
        [[0, 3, 2, 0, 2, 1], 1],
        [[0, 1, 2, 0, 2, 3], -1],
      ] as [number[], number][])
        for (const k of order)
          S.v(
            q[k]![0],
            q[k]![1],
            o.z,
            0,
            0,
            nz,
            c[0],
            c[1],
            c[2],
            q[k]![0] * 0.5,
            q[k]![1] * 0.5,
            L_CLOTH,
            0.95,
            q[k]![2],
            0,
          )
    }
}

export const PROP = {
  barrel(S: Soup, x: number, y: number, z: number, s = 1, rng: Rng) {
    const c = mulC(COL.wood, 0.8 + 0.3 * rng())
    S.cyl(0.2 * s, 0.27 * s, x, y + 0.135 * s, z, c, { n: 8, l: L_WOOD, rt: 1.16 })
    S.cyl(0.232 * s, 0.27 * s, x, y + 0.405 * s, z, c, { n: 8, l: L_WOOD, rt: 0.86 })
    for (const h of [0.06, 0.27, 0.48])
      S.cyl((h === 0.27 ? 0.242 : 0.215) * s, 0.035 * s, x, y + h * s, z, COL.iron, {
        n: 8,
        l: L_METAL,
        rough: 0.6,
      })
  },
  crate(S: Soup, x: number, y: number, z: number, s: number, rng: Rng, ry = 0) {
    const c = mulC(COL.woodL, 0.75 + 0.3 * rng()),
      o = (): SoupOpts => ({ l: L_WOOD, r: [0, ry, 0] })
    S.box(s, s, s, x, y + s / 2, z, c, o())
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      S.box(
        s * 0.12,
        s * 1.04,
        s * 0.12,
        x + (dx! * Math.cos(ry) + dz! * Math.sin(ry)) * s * 0.47,
        y + s / 2,
        z + (-dx! * Math.sin(ry) + dz! * Math.cos(ry)) * s * 0.47,
        COL.woodD,
        o(),
      )
    S.box(s * 1.04, s * 0.1, s * 1.04, x, y + s * 0.97, z, COL.woodD, o())
  },
  tree(S: Soup, rng: Rng, h: number, o: TreeOpts = {}) {
    const bark = o.bark || mulC(COL.bark, 0.8 + 0.4 * rng())
    const branch = (a: Vec3, d: Vec3, len: number, r: number, depth: number) => {
      const b: Vec3 = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len],
        hot = o.tipEmis && depth >= 3
      S.seg(a, b, r, r * 0.64, hot ? o.tip! : bark, {
        l: L_WOOD,
        n: depth > 1 ? 4 : 6,
        sway: depth >= 2 ? 0.35 + depth * 0.15 : 0,
        emis: hot ? o.tipEmis : 0,
      })
      if (depth >= 4 || len < 0.3) return
      const kids = depth === 0 ? rng.int(2, 3) : rng.int(1, 2)
      for (let k = 0; k < kids; k++) {
        const nd: Vec3 = [
            d[0] + rng.range(-1, 1),
            d[1] * 0.5 + rng.range(0.05, 0.7),
            d[2] + rng.range(-1, 1),
          ],
          l = Math.hypot(nd[0], nd[1], nd[2])
        branch(
          b,
          [nd[0] / l, nd[1] / l, nd[2] / l],
          len * rng.range(0.55, 0.8),
          r * 0.58,
          depth + 1,
        )
      }
      if (depth < 2) {
        const nd: Vec3 = [d[0] + rng.range(-0.3, 0.3), 1, d[2] + rng.range(-0.3, 0.3)],
          l = Math.hypot(nd[0], nd[1], nd[2])
        branch(b, [nd[0] / l, nd[1] / l, nd[2] / l], len * 0.72, r * 0.64, depth + 1)
      }
    }
    S.cyl(h * 0.12, 0.3, 0, 0.1, 0, bark, { n: 6, l: L_WOOD, rt: 0.7 })
    branch(
      [0, 0.05, 0],
      [rng.range(-0.15, 0.15), 1, rng.range(-0.15, 0.15)],
      h * 0.42,
      h * 0.075,
      0,
    )
  },
  stump(S: Soup, rng: Rng) {
    S.cyl(0.3, 0.45, 0, 0.2, 0, COL.bark, { n: 7, l: L_WOOD, rt: 0.8 })
    S.cyl(0.235, 0.04, 0, 0.44, 0, COL.woodL, { n: 7, l: L_WOOD })
    for (let k = 0; k < 3; k++) {
      const a = rng() * TAU
      S.seg(
        [Math.cos(a) * 0.2, 0.12, Math.sin(a) * 0.2],
        [Math.cos(a) * 0.6, -0.05, Math.sin(a) * 0.6],
        0.09,
        0.04,
        COL.bark,
        { l: L_WOOD, n: 5 },
      )
    }
  },
  grave(S: Soup, rng: Rng) {
    const T = new Soup(),
      w = rng.range(0.44, 0.62),
      h = rng.range(0.62, 1.0),
      c = mixC(COL.stoneD, COL.stoneL, rng()),
      kind = rng.int(0, 3)
    if (kind === 0) {
      T.box(w, h * 0.8, 0.15, 0, h * 0.4, 0, c, { l: L_ROCK })
      T.cyl(w / 2, 0.15, 0, h * 0.8, 0, c, { n: 8, l: L_ROCK, r: [HPI, 0, 0] })
    } else if (kind === 1) {
      T.box(0.15, h * 1.15, 0.14, 0, h * 0.57, 0, c, { l: L_ROCK })
      T.box(w * 1.1, 0.15, 0.14, 0, h * 0.8, 0, c, { l: L_ROCK })
    } else if (kind === 2) {
      T.box(w, h * 0.9, 0.16, 0, h * 0.45, 0, c, { l: L_ROCK })
      T.box(w * 0.7, 0.14, 0.16, 0, h * 0.95, 0, c, { l: L_ROCK })
      T.box(w * 1.2, 0.12, 0.3, 0, 0.06, 0, mulC(c, 0.8), { l: L_ROCK })
    } else {
      T.box(w * 0.9, h * 0.55, 0.15, 0, h * 0.27, 0, c, { l: L_ROCK })
      T.box(w * 0.5, h * 0.2, 0.15, -w * 0.18, h * 0.62, 0, c, { l: L_ROCK, r: [0, 0, 0.3] })
    }
    S.merge(T, {
      r: [rng.range(-0.2, 0.2), rng.range(-0.3, 0.3), rng.range(-0.16, 0.16)],
      ao: [0, 0.4, 0.55],
    })
    S.ico(0.5, 0, 0.0, 0.62, mulC(COL.earthD, 1.1), { sc: [0.75, 0.22, 1.25], l: L_DIRT, d: 1 })
  },
  cart(S: Soup, rng: Rng, broken: boolean) {
    const w = COL.wood,
      wd = COL.woodD,
      o = (): SoupOpts => ({ l: L_WOOD })
    S.box(1.6, 0.08, 0.9, 0, 0.56, 0, w, o())
    for (const zz of [-0.45, 0.45]) {
      S.box(1.6, 0.28, 0.06, 0, 0.74, zz, w, o())
      for (const xx of [-0.7, 0, 0.7]) S.box(0.07, 0.4, 0.08, xx, 0.74, zz * 1.04, wd, o())
    }
    S.box(0.06, 0.28, 0.9, -0.8, 0.74, 0, w, o())
    const wheel = (x: number, z: number, lean: boolean) => {
      const T = new Soup()
      T.add(gTorus(10, 0.13, 4), { s: 0.4, c: wd, l: L_WOOD })
      T.cyl(0.07, 0.14, 0, 0, 0, COL.iron, { n: 6, l: L_METAL, r: [HPI, 0, 0] })
      for (let k = 0; k < 4; k++)
        T.box(0.74, 0.05, 0.05, 0, 0, 0, w, { l: L_WOOD, r: [0, 0, (k * PI) / 4] })
      S.merge(T, { p: [x, lean ? 0.12 : 0.4, z], r: [lean ? 1.35 : 0, 0, lean ? 0.3 : 0] })
    }
    wheel(-0.25, 0.56, false)
    if (!broken) wheel(-0.25, -0.56, false)
    else wheel(0.5, -1.0, true)
    S.box(0.08, 0.08, 1.2, -0.25, 0.4, 0, wd, o())
    for (const zz of [-0.3, 0.3])
      S.seg([0.8, 0.54, zz], [2.0, broken ? 0.1 : 0.34, zz * 1.1], 0.04, 0.035, wd, { l: L_WOOD })
    S.ico(0.26, 0.35, 0.74, 0.1, COL.clothT, { sc: [1.2, 0.7, 1], l: L_CLOTH, d: 1 })
    S.ico(0.24, -0.05, 0.72, -0.18, mulC(COL.clothT, 0.8), { sc: [1, 0.7, 1.2], l: L_CLOTH, d: 1 })
    PROP.barrel(S, -0.5, 0.6, 0.12, 0.8, rng)
  },
  bones(S: Soup, rng: Rng, n = 5) {
    for (let k = 0; k < n; k++) {
      const a = rng() * TAU,
        l = rng.range(0.2, 0.45),
        x = rng.range(-0.4, 0.4),
        z = rng.range(-0.4, 0.4)
      S.seg(
        [x, 0.04, z],
        [x + Math.cos(a) * l, 0.05 + rng() * 0.08, z + Math.sin(a) * l],
        0.03,
        0.03,
        mulC(COL.bone, 0.7 + 0.3 * rng()),
        { l: L_BONE, n: 5 },
      )
    }
    if (rng() < 0.7)
      PROP.skull(S, rng.range(-0.2, 0.2), 0.13, rng.range(-0.2, 0.2), 0.15, rng() * TAU)
  },
  skull(S: Soup, x: number, y: number, z: number, r: number, ry: number) {
    const T = new Soup()
    T.sph(r, 0, 0, 0, COL.bone, { sc: [1, 0.95, 1.1], l: L_BONE, w: 7, h: 5 })
    T.box(r * 1.1, r * 0.55, r * 0.8, 0, -r * 0.65, r * 0.32, COL.boneD, { l: L_BONE })
    for (const s of [-1, 1])
      T.box(r * 0.42, r * 0.38, r * 0.2, s * r * 0.42, -r * 0.05, r * 1.0, COL.black, { jit: 0 })
    S.merge(T, { p: [x, y, z], ry, ao: null })
  },
  ribcage(S: Soup, rng: Rng) {
    const b = COL.bone
    S.seg([-1.6, 0.5, 0], [1.6, 0.7, 0], 0.1, 0.08, b, { l: L_BONE })
    for (let k = 0; k < 6; k++) {
      const x = -1.3 + k * 0.5,
        s = 1 - Math.abs(k - 2.5) * 0.12
      for (const side of [-1, 1]) {
        if (rng() < 0.15) continue
        let p: Vec3 = [x, 0.55, 0]
        const pts: Vec3[] = [
          [x, 0.95 * s, side * 0.55 * s],
          [x + 0.05, 1.25 * s, side * 0.95 * s],
          [x + 0.1, 0.85 * s, side * 1.15 * s],
          [x + 0.12, 0.1, side * 1.05 * s],
        ]
        for (const q of pts) {
          S.seg(p, q, 0.06, 0.05, mulC(b, 0.8 + 0.2 * rng()), { l: L_BONE, n: 5 })
          p = q
        }
      }
    }
    S.ico(0.5, 2.15, 0.55, 0, b, { sc: [1.35, 0.8, 0.85], l: L_BONE, d: 1 })
    S.ico(0.3, 2.85, 0.4, 0, COL.boneD, { sc: [1.3, 0.6, 0.7], l: L_BONE, d: 1 })
    for (const side of [-1, 1]) {
      S.seg([2.0, 0.8, side * 0.3], [1.7, 1.4, side * 0.75], 0.1, 0.02, b, { l: L_BONE, n: 5 })
      S.box(0.2, 0.16, 0.08, 2.3, 0.62, side * 0.4, COL.black, { jit: 0 })
    }
  },
  web(S: Soup, a: Vec3, b: Vec3, c: Vec3) {
    const col = mulC(COL.stoneL, 1.5),
      th = 0.011
    const lerp3 = (p: Vec3, q: Vec3, t: number): Vec3 => [
      lerp(p[0], q[0], t),
      lerp(p[1], q[1], t),
      lerp(p[2], q[2], t),
    ]
    for (let k = 0; k <= 4; k++)
      S.seg(a, lerp3(b, c, k / 4), th, th, col, { n: 3, emis: 0.015, jit: 0, sway: 0.25 })
    for (let r = 1; r <= 3; r++)
      for (let k = 0; k < 4; k++)
        S.seg(
          lerp3(a, lerp3(b, c, k / 4), r / 3.3),
          lerp3(a, lerp3(b, c, (k + 1) / 4), r / 3.3 - 0.04),
          th,
          th,
          col,
          { n: 3, emis: 0.015, jit: 0, sway: 0.25 },
        )
  },
  banner(S: Soup, rng: Rng, col: RGB, h = 2.8) {
    S.seg([0, 0, 0], [0, h, 0], 0.055, 0.04, COL.woodD, { l: L_WOOD })
    S.seg([-0.08, h - 0.2, 0], [0.82, h - 0.2, 0], 0.03, 0.03, COL.woodD, { l: L_WOOD, n: 5 })
    S.cone(0.07, 0.2, 0, h + 0.1, 0, COL.iron, { n: 4, l: L_METAL })
    clothPanel(S, {
      x0: 0.04,
      x1: 0.78,
      yTop: h - 0.23,
      len: 1.45,
      z: 0,
      col,
      col2: mulC(COL.gold, 0.6),
      rng,
    })
  },
  fence(S: Soup, rng: Rng, len: number) {
    const nP = Math.max(2, Math.round(len) + 1)
    for (let k = 0; k < nP; k++) {
      const x = -len / 2 + (k * len) / (nP - 1),
        lean = rng.range(-0.14, 0.14),
        hh = rng.range(0.72, 0.95)
      S.box(0.1, hh, 0.1, x, hh / 2, 0, mulC(COL.wood, 0.7 + 0.3 * rng()), {
        l: L_WOOD,
        r: [lean, 0, rng.range(-0.12, 0.12)],
      })
      if (k < nP - 1)
        for (const y of [0.36, 0.68]) {
          if (rng() < 0.22) continue
          const drop = rng() < 0.15 ? -0.3 : 0
          S.seg(
            [x, y, 0],
            [x + len / (nP - 1), y + drop + rng.range(-0.04, 0.04), 0],
            0.035,
            0.035,
            mulC(COL.woodL, 0.7 + 0.3 * rng()),
            { l: L_WOOD, n: 4 },
          )
        }
    }
  },
  palisade(S: Soup, rng: Rng, len: number) {
    for (let x = -len / 2; x < len / 2; x += 0.27) {
      if (rng() < 0.1) continue
      const hh = rng.range(1.25, 1.75),
        lean: Vec3 = [rng.range(-0.1, 0.1), 0, rng.range(-0.12, 0.12)],
        c = mulC(COL.wood, 0.65 + 0.35 * rng()),
        T = new Soup()
      T.cyl(0.12, hh, 0, hh / 2, 0, c, { n: 6, l: L_WOOD })
      T.cone(0.12, 0.3, 0, hh + 0.15, 0, mulC(c, 1.15), { n: 6, l: L_WOOD })
      S.merge(T, { p: [x, -0.1, rng.range(-0.04, 0.04)], r: lean, ao: [0, 0.5, 0.6] })
    }
    S.box(len, 0.09, 0.07, 0, 0.95, 0.13, COL.woodD, { l: L_WOOD })
  },
  well(S: Soup, rng: Rng) {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU
      S.box(
        0.44,
        0.56,
        0.26,
        Math.cos(a) * 0.68,
        0.28,
        Math.sin(a) * 0.68,
        mixC(COL.stoneD, COL.stoneL, rng()),
        { l: L_MASON, r: [0, -a + HPI, 0] },
      )
    }
    S.cyl(0.6, 0.06, 0, 0.3, 0, COL.black, { n: 10, jit: 0 })
    for (const s of [-1, 1]) S.box(0.1, 1.7, 0.1, s * 0.72, 0.85, 0, COL.woodD, { l: L_WOOD })
    S.seg([-0.8, 1.45, 0], [0.8, 1.45, 0], 0.05, 0.05, COL.wood, { l: L_WOOD })
    for (const s of [-1, 1])
      S.box(1.75, 0.05, 0.62, 0, 1.86, s * 0.26, COL.slate, { l: L_SLATE, r: [s * 0.62, 0, 0] })
    S.seg([0.15, 1.45, 0], [0.15, 0.75, 0], 0.012, 0.012, COL.rope, { n: 3 })
    S.cyl(0.12, 0.2, 0.15, 0.68, 0, COL.wood, { n: 7, l: L_WOOD, rt: 1.2 })
  },
  wallRun(S: Soup, rng: Rng, len: number, hMax: number) {
    let x = -len / 2,
      h = hMax * rng.range(0.5, 1)
    while (x < len / 2) {
      const w = rng.range(0.9, 1.4)
      h = clamp(h + rng.range(-1.1, 0.7), 0.5, hMax)
      const edge = Math.min(1, (len / 2 - Math.abs(x + w / 2)) / 1.4 + 0.25),
        hh = h * edge,
        c = mixC(COL.stoneD, COL.stone, rng())
      S.box(w, hh, 0.62, x + w / 2, hh / 2, 0, c, { l: L_MASON })
      for (let j = 0; j < 3; j++)
        if (rng() < 0.6)
          S.box(
            w * rng.range(0.25, 0.45),
            rng.range(0.2, 0.5),
            0.62,
            x + w * (0.2 + j * 0.3),
            hh + 0.15,
            0,
            mixC(COL.stoneD, COL.stoneL, rng()),
            { l: L_MASON },
          )
      if (hh > 2.2 && rng() < 0.5)
        S.box(0.3, 0.8, 0.7, x + w / 2, hh * 0.62, 0, COL.black, { jit: 0 })
      if (rng() < 0.5)
        S.rock(
          rng.range(0.2, 0.4),
          x + rng.range(0, w),
          0.1,
          rng.sign() * rng.range(0.5, 0.9),
          mixC(COL.stoneD, COL.stone, rng()),
        )
      x += w
    }
    S.box(len * 0.9, 0.22, 0.86, 0, 0.08, 0, COL.stoneD, { l: L_MASON })
  },
  towerRuin(S: Soup, rng: Rng) {
    const R = 1.35,
      n = 10,
      hs = []
    for (let k = 0; k < n; k++) hs.push(clamp(4.4 - k * 0.42 + rng.range(-0.4, 0.4), 0.7, 4.6))
    S.cyl(R + 0.35, 0.4, 0, 0.2, 0, COL.stoneD, { n: 10, l: L_MASON })
    for (let k = 0; k < n; k++) {
      if (k === n - 1) continue
      const a = (k / n) * TAU,
        c = mixC(COL.stoneD, COL.stone, rng())
      S.box(0.92, hs[k]!, 0.42, Math.cos(a) * R, hs[k]! / 2 + 0.3, Math.sin(a) * R, c, {
        l: L_MASON,
        r: [0, -a + HPI, 0],
      })
      if (rng() < 0.7)
        S.box(
          0.4,
          rng.range(0.2, 0.5),
          0.42,
          Math.cos(a + 0.1) * R,
          hs[k]! + 0.5,
          Math.sin(a + 0.1) * R,
          mixC(COL.stoneD, COL.stoneL, rng()),
          { l: L_MASON, r: [0, -a + HPI, 0] },
        )
      if (hs[k]! > 2.6 && k & 1)
        S.box(0.2, 0.6, 0.5, Math.cos(a) * R, hs[k]! * 0.65, Math.sin(a) * R, COL.black, {
          jit: 0,
          r: [0, -a + HPI, 0],
        })
    }
    for (let k = 0; k < 3; k++) {
      const a = rng() * TAU
      S.seg(
        [Math.cos(a) * R, 2.1, Math.sin(a) * R],
        [Math.cos(a + 2.4) * R * 0.6, 2.0 - rng() * 0.8, Math.sin(a + 2.4) * R * 0.6],
        0.07,
        0.06,
        COL.woodD,
        { l: L_WOOD, n: 4 },
      )
    }
    for (let k = 0; k < 7; k++) {
      const a = rng() * TAU,
        d = rng.range(1.9, 3.0)
      S.box(
        rng.range(0.3, 0.6),
        rng.range(0.2, 0.4),
        rng.range(0.3, 0.5),
        Math.cos(a) * d,
        0.12,
        Math.sin(a) * d,
        mixC(COL.stoneD, COL.stone, rng()),
        { l: L_MASON, r: [rng() * 0.5, rng() * 3, rng() * 0.5] },
      )
    }
  },
  signpost(S: Soup) {
    S.box(0.1, 1.7, 0.1, 0, 0.85, 0, COL.woodD, { l: L_WOOD, r: [0, 0, 0.06] })
    S.box(0.8, 0.2, 0.05, 0.28, 1.45, 0.06, COL.woodL, { l: L_WOOD, r: [0, 0.2, -0.08] })
    S.box(0.7, 0.18, 0.05, -0.22, 1.15, 0.06, COL.wood, { l: L_WOOD, r: [0, -0.25, 0.1] })
  },
  gibbet(S: Soup) {
    S.box(0.16, 3.0, 0.16, 0, 1.5, 0, COL.woodD, { l: L_WOOD })
    S.box(1.2, 0.13, 0.13, 0.5, 2.9, 0, COL.woodD, { l: L_WOOD })
    S.seg([0, 2.2, 0], [0.6, 2.85, 0], 0.05, 0.05, COL.wood, { l: L_WOOD, n: 4 })
    S.seg([0.95, 2.85, 0], [0.95, 2.3, 0], 0.015, 0.015, COL.iron, { n: 3 })
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU
      S.seg(
        [0.95 + Math.cos(a) * 0.2, 2.3, Math.sin(a) * 0.2],
        [0.95 + Math.cos(a) * 0.2, 1.5, Math.sin(a) * 0.2],
        0.014,
        0.014,
        COL.iron,
        { n: 3, l: L_METAL, sway: 0.12 },
      )
    }
    for (const y of [2.3, 1.9, 1.5])
      S.add(gTorus(8, 0.08, 3), {
        s: 0.2,
        p: [0.95, y, 0],
        r: [HPI, 0, 0],
        c: COL.iron,
        l: L_METAL,
        sway: 0.12,
      })
    PROP.skull(S, 0.95, 1.72, 0, 0.11, 1)
  },
  cairn(S: Soup, rng: Rng) {
    let y = 0,
      r = rng.range(0.3, 0.42)
    for (let k = 0; k < 4; k++) {
      S.rock(
        r,
        rng.range(-0.05, 0.05),
        y + r * 0.45,
        rng.range(-0.05, 0.05),
        mixC(COL.stoneD, COL.stoneL, rng()),
        { sq: 0.6 },
      )
      y += r * 0.72
      r *= 0.74
    }
  },
  statue(S: Soup) {
    const c = COL.stone,
      m = () => ({ l: L_ROCK })
    S.box(1.1, 0.6, 1.1, 0, 0.3, 0, COL.stoneD, { l: L_MASON })
    S.box(0.9, 0.15, 0.9, 0, 0.67, 0, COL.stoneL, { l: L_MASON })
    for (const s of [-1, 1]) S.box(0.2, 0.75, 0.22, s * 0.16, 1.1, 0, c, m())
    S.box(0.62, 0.7, 0.34, 0, 1.8, 0, c, m())
    S.box(0.2, 0.7, 0.2, -0.42, 1.75, 0.05, c, { l: L_ROCK, r: [0.2, 0, 0.15] })
    S.box(0.2, 0.35, 0.2, 0.42, 1.95, 0, c, m())
    S.box(0.1, 1.3, 0.08, -0.5, 1.25, 0.2, COL.stoneL, m())
    S.rock(0.2, 0.7, 0.1, 0.5, c)
    S.rock(0.16, 0.5, 0.08, 0.75, c)
  },
  tuft(S: Soup, rng: Rng) {
    const c = mulC(mixC(COL.tuftA, COL.tuftB, rng() * 0.6), 0.8 + 0.5 * rng())
    for (let k = 0; k < rng.int(3, 5); k++) {
      const a = rng() * TAU,
        l = rng.range(0.22, 0.42),
        bx = Math.cos(a) * 0.06,
        bz = Math.sin(a) * 0.06,
        tx = Math.cos(a) * l * 0.5,
        tz = Math.sin(a) * l * 0.5,
        w = 0.035
      const A: Vec3 = [bx - Math.sin(a) * w, 0, bz + Math.cos(a) * w],
        Bp: Vec3 = [bx + Math.sin(a) * w, 0, bz - Math.cos(a) * w],
        T: Vec3 = [tx, l, tz]
      for (const [p, sw] of [
        [A, 0],
        [Bp, 0],
        [T, 0.7],
        [A, 0],
        [T, 0.7],
        [Bp, 0],
      ] as [Vec3, number][])
        S.v(p[0], p[1], p[2], 0, 1, 0, c[0], c[1], c[2], 0, 0, L_PLAIN, 1, sw, 0)
    }
  },
} as PropFns

export function buildBridge(B: Board) {
  const i = B.ci0,
    x = B.px[i]!,
    z = B.pz[i]!,
    ang = Math.atan2(B.tz[i]!, B.tx[i]!),
    rng = B.rng,
    T = new Soup()
  const y0 = B.py[i],
    bed = B.wlc - 0.5 - y0!,
    spring = B.wlc + 0.08 - y0!,
    wHalf = ROAD_HALF + 0.34,
    A = 1.3
  const yd = (u: number) => B.py[clamp(Math.round(i + u / PATH_STEP), 0, B.n - 1)]! - y0!
  const crown = yd(0) - 0.34
  const yArch = (u: number) =>
    spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - (u / A) * (u / A)))
  const mc = () => mixC(COL.stoneD, COL.stoneL, rng())
  for (let k = -5; k < 5; k++) {
    const u = (k + 0.5) * 0.62,
      top = yd(u)
    T.box(0.63, 0.26, wHalf * 2 - 0.1, u, top - 0.16, 0, COL.stoneD, { l: L_MASON })
    for (const side of [-1, 1]) {
      const zz = side * wHalf
      T.box(0.63, 0.52, 0.3, u, top + 0.22, zz, mc(), { l: L_MASON })
      if (k % 2 === 0) T.box(0.3, 0.14, 0.36, u, top + 0.55, zz, mc(), { l: L_MASON })
      const bot = Math.abs(u) < A ? yArch(u) : bed - 0.3
      if (top - 0.05 - bot > 0.04)
        T.box(0.63, top - 0.05 - bot, 0.3, u, (top - 0.05 + bot) / 2, zz, mc(), { l: L_MASON })
    }
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k <= 8; k++) {
      const th = (PI * k) / 8,
        u = Math.cos(th) * A
      T.box(
        0.42,
        0.22,
        0.38,
        u,
        spring + (crown - spring) * Math.sin(th) - 0.05,
        side * wHalf,
        COL.stoneL,
        { l: L_MASON, r: [0, 0, th - HPI] },
      )
    }
    for (const u of [-3.25, 3.25]) {
      const t = yd(u)
      T.box(0.5, 1.25, 0.5, u, t + 0.3, side * wHalf, mc(), { l: L_MASON })
      T.box(0.62, 0.13, 0.62, u, t + 0.98, side * wHalf, COL.stoneL, { l: L_MASON })
      T.cone(0.2, 0.25, u, t + 1.15, side * wHalf, COL.stoneD, { n: 4, l: L_ROCK })
    }
  }
  if (B.bio.key === 'frost')
    for (const side of [-1, 1])
      for (let u = -1.15; u <= 1.16; u += 0.21) {
        const h = rng.range(0.12, 0.55)
        T.cone(0.04 + 0.03 * rng(), h, u, yArch(u) - h / 2 - 0.04, side * (wHalf + 0.03), COL.ice, {
          n: 5,
          r: [PI, 0, 0],
          rough: 0.14,
          emis: 0.012,
        })
      }
  B.put(T, x, z, { y: y0, ry: -ang, ao: null })
  B.bridge = { x, z, y: y0! }
}

export function buildPads(B: Board) {
  const bright = B.bio.key === 'frost' || B.bio.key === 'dunes',
    top = bright ? C(0x5a6070) : C(0x8e929e),
    rim = bright ? C(0x363a46) : C(0x565a66),
    brass = mulC(COL.brass, bright ? 1.7 : 1.25)
  for (const p of B.pads) {
    const T = new Soup(),
      rng = B.rng
    T.cyl(1.36, 0.34, 0, 0.12, 0, mulC(rim, 0.8), { n: 8, l: L_MASON, r: [0, PI / 8, 0] })
    T.cyl(1.2, 0.05, 0, 0.3, 0, top, { n: 8, l: L_MASON, r: [0, PI / 8, 0], emis: 0.03 })
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU
      T.box(
        0.46,
        0.2,
        0.28,
        Math.cos(a) * 1.34,
        0.1 + rng() * 0.06,
        Math.sin(a) * 1.34,
        mixC(rim, top, rng() * 0.5),
        { l: L_ROCK, r: [rng.range(-0.1, 0.1), -a + HPI, 0], emis: 0.026 },
      )
    }
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * TAU
      T.box(0.62, 0.03, 0.09, Math.cos(a) * 0.8, 0.333, Math.sin(a) * 0.8, brass, {
        l: L_METAL,
        rough: 0.4,
        emis: 0.07,
        jit: 0,
        r: [0, -a + HPI, 0],
      })
    }
    for (const r of [0, HPI])
      T.box(0.5, 0.03, 0.09, 0, 0.333, 0, brass, {
        l: L_METAL,
        rough: 0.4,
        emis: 0.07,
        jit: 0,
        r: [0, r, 0],
      })
    B.put(T, p.x, p.z, { y: p.y0, ry: rng() * TAU, ao: [0, 0.3, 0.7] })
  }
}

function keepKit(B: Board) {
  const rng = B.rng,
    kx = B.kx,
    ky = B.keepY,
    oz = -12.35
  const TG = new Soup(),
    TT = new Soup()
  const st = COL.stone,
    sdk = COL.stoneD,
    sl = COL.stoneL
  const mc = () => mixC(sdk, sl, rng() * 0.8 + 0.1)
  const mas = (
    S: Soup,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    c?: RGB,
    o: SoupOpts = {},
  ) => S.box(w, h, d, x, y, z, c || mc(), Object.assign({ l: L_MASON }, o))
  return { B, rng, kx, ky, oz, TG, TT, st, sdk, sl, mc, mas }
}

type KeepKit = ReturnType<typeof keepKit>

function buildRuinedTower(
  keep: KeepKit,
  x: number,
  z: number,
  w: number,
  h: number,
  broken: boolean,
) {
  const { rng, TG, st, sdk, sl, mc, mas } = keep
  mas(TG, w + 0.34, 0.6, w + 0.34, x, 0.3, z, sdk)
  mas(TG, w, h, w, x, h / 2, z, st, { jit: 0.03 })
  for (let c = 0; c < 4; c++)
    mas(TG, w + 0.04, 0.22, w + 0.04, x, 0.9 + (c * (h - 1.2)) / 3.2, z, mc())
  mas(TG, w + 0.36, 0.3, w + 0.36, x, h + 0.12, z, sl)
  for (const [dx, dz] of [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ]) {
    if (broken && rng() < 0.55) continue
    mas(
      TG,
      0.42,
      broken ? rng.range(0.2, 0.5) : 0.48,
      0.42,
      x + dx! * (w / 2 - 0.05),
      h + 0.5,
      z + dz! * (w / 2 - 0.05),
    )
  }
  TG.box(0.14, 0.8, 0.1, x, h * 0.62, z + w / 2 + 0.01, COL.black, { jit: 0 })
  TG.box(0.1, 0.8, 0.14, x + w / 2 + 0.01, h * 0.5, z, COL.black, { jit: 0 })
  if (broken)
    for (let k = 0; k < 3; k++)
      TG.rock(rng.range(0.22, 0.4), x + rng.range(-1.2, 1.4), 0.15, z + rng.range(0.9, 1.6), mc())
}

function buildGateway(keep: KeepKit) {
  const { TG, st, sl, mas } = keep
  mas(TG, 2.7, 1.25, 1.3, 0, 3.2, -0.75, st)
  for (let k = 0; k <= 8; k++) {
    const th = (PI * k) / 8
    mas(TG, 0.4, 0.3, 1.4, Math.cos(th) * 1.12, 1.5 + Math.sin(th) * 1.12, -0.75, sl, {
      r: [0, 0, th - HPI],
    })
  }
  for (const s of [-1, 1]) {
    mas(TG, 0.5, 0.9, 1.3, s * 1.12, 2.3, -0.75, st)
    mas(TG, 0.3, 1.5, 1.34, s * 1.2, 0.75, -0.75, sl)
  }
  TG.box(2.2, 2.7, 0.2, 0, 1.35, -1.3, COL.black, { jit: 0 })
  TG.box(2.2, 0.2, 1.2, 0, 2.75, -0.8, COL.black, { jit: 0 })
  for (const bx of [-0.8, -0.4, 0, 0.4, 0.8]) {
    TG.box(0.07, 0.95, 0.07, bx, 2.15, -0.3, COL.iron, { l: L_METAL })
    TG.cone(0.06, 0.16, bx, 1.6, -0.3, COL.iron, { n: 4, l: L_METAL, r: [PI, 0, 0] })
  }
  for (const by of [1.95, 2.4]) TG.box(2.0, 0.07, 0.07, 0, by, -0.3, COL.iron, { l: L_METAL })
  for (const bx of [-1.02, -0.34, 0.34, 1.02]) mas(TG, 0.42, 0.44, 0.42, bx, 4.05, -0.3)
  mas(TG, 2.9, 0.2, 1.5, 0, 3.9, -0.75, sl)
}

function buildCurtainWalls(keep: KeepKit) {
  const { rng, TG, st, sl, mc, mas } = keep
  const run = (x0: number, dir: number, hs: number[]) =>
    hs.forEach((h, k) => {
      const x = x0 + dir * (k + 0.5) * 1.35
      mas(TG, 1.35, h, 0.95, x, h / 2, -0.95, k & 1 ? st : mc())
      if (h > 2.4) {
        mas(TG, 1.45, 0.2, 1.1, x, h + 0.1, -0.95, sl)
        for (const dx of [-0.4, 0.4]) mas(TG, 0.4, 0.42, 0.3, x + dx, h + 0.4, -0.55)
      } else
        for (let j = 0; j < 3; j++)
          if (rng() < 0.7)
            mas(
              TG,
              rng.range(0.3, 0.55),
              rng.range(0.2, 0.6),
              0.9,
              x + rng.range(-0.4, 0.4),
              h + 0.15,
              -0.95,
            )
      if (h < 1.6)
        for (let j = 0; j < 3; j++)
          TG.rock(
            rng.range(0.2, 0.42),
            x + rng.range(-0.7, 0.7),
            0.12,
            rng.range(-0.2, 0.9) - 0.5,
            mc(),
          )
    })
  run(-3.3, -1, [3.1, 3.1, 2.3, 1.3, 0.6])
  run(3.3, 1, [3.0, 2.0, 1.1])
  for (let k = 0; k < 5; k++) {
    const h = [3.4, 2.4, 3.6, 1.6, 2.8][k],
      x = -4.7 + k * 1.3
    mas(TG, 1.3, h!, 0.7, x, h! / 2, -5.3)
    if (h! > 3) TG.box(0.36, 1.0, 0.74, x, h! * 0.62, -5.3, COL.black, { jit: 0 })
  }
  mas(TG, 0.7, 2.6, 3.4, -5.0, 1.3, -3.4)
  mas(TG, 0.7, 1.2, 1.0, -5.0, 0.6, -1.5)
  for (let k = 0; k < 4; k++)
    TG.seg(
      [-4.6, 2.5 - k * 0.12, -4.9 + k * 0.7],
      [-1.6 + rng() * 0.8, 1.2 + rng(), -4.6 + k * 0.7],
      0.08,
      0.07,
      COL.woodD,
      { l: L_WOOD, n: 4 },
    )
}

function buildCourtyard(keep: KeepKit) {
  const { B, rng, kx, ky, oz, TG } = keep
  PROP.barrel(TG, -3.6, 0.05, -2.2, 1.1, rng)
  PROP.barrel(TG, -3.1, 0.05, -2.6, 1, rng)
  PROP.crate(TG, -3.9, 0.05, -3.2, 0.55, rng, 0.4)
  clothPanel(TG, {
    x0: 1.85,
    x1: 2.75,
    yTop: 3.2,
    len: 1.6,
    z: 0.25,
    col: COL.clothR,
    col2: mulC(COL.gold, 0.6),
    rng,
    sway: 0.5,
    rag: 0.7,
  })
  for (const s of [-1, 1]) {
    TG.seg([s * 1.32, 1.9, -0.08], [s * 1.32, 2.1, 0.32], 0.035, 0.03, COL.iron, {
      l: L_METAL,
      n: 4,
    })
    TG.cyl(0.09, 0.14, s * 1.32, 2.14, 0.34, COL.iron, { n: 6, l: L_METAL, rt: 1.4 })
    B.fires.push({ x: kx + s * 1.32, y: ky + 2.3, z: oz + 0.34, size: 0.42, type: 'sconce' })
  }
}

function buildBackTurret(keep: KeepKit) {
  const { rng, TG, sdk, mas } = keep
  TG.cyl(1.5, 2.4, 2.4, 1.2, -4.2, sdk, { n: 8, l: L_MASON, rt: 0.92 })
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU,
      h = rng.range(0.2, 1.3)
    if (rng() < 0.3) continue
    mas(
      TG,
      0.9,
      h,
      0.4,
      2.4 + Math.cos(a) * 1.2,
      2.4 + h / 2,
      -4.2 + Math.sin(a) * 1.2,
      undefined,
      {
        r: [0, -a + HPI, 0],
      },
    )
  }
}

function buildBeaconTower(keep: KeepKit, bx: number, bz: number, bh: number) {
  const { rng, TT, st, sdk, sl, mc, mas } = keep
  TT.cyl(1.9, 1.3, bx, 0.65, bz, sdk, { n: 8, l: L_MASON, rt: 0.84 })
  TT.cyl(1.52, bh, bx, bh / 2, bz, st, { n: 8, l: L_MASON, rt: 0.9, jit: 0.03 })
  for (let c = 0; c < 6; c++)
    TT.cyl(1.54 - c * 0.027, 0.2, bx, 1.7 + c * 1.0, bz, mc(), { n: 8, l: L_MASON })
  TT.cyl(1.42, 0.55, bx, bh - 0.15, bz, sl, { n: 8, l: L_MASON, rt: 1.26 })
  TT.cyl(1.82, 0.22, bx, bh + 0.22, bz, st, { n: 8, l: L_MASON })
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU
    if (k === 1) continue
    mas(TT, 0.6, 0.5, 0.32, bx + Math.cos(a) * 1.6, bh + 0.58, bz + Math.sin(a) * 1.6, undefined, {
      r: [0, -a + HPI, 0],
    })
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + 0.4
    TT.box(
      0.12,
      0.9,
      0.12,
      bx + Math.cos(a) * 1.45,
      bh * (0.4 + (k & 1) * 0.22),
      bz + Math.sin(a) * 1.45,
      COL.black,
      { jit: 0, r: [0, -a, 0] },
    )
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + 0.2
    TT.seg(
      [bx + Math.cos(a) * 1.4, bh - 0.55, bz + Math.sin(a) * 1.4],
      [bx + Math.cos(a) * 2.2, bh - 0.4, bz + Math.sin(a) * 2.2],
      0.07,
      0.06,
      COL.woodD,
      { l: L_WOOD, n: 4 },
    )
  }
  TT.cyl(0.6, 0.55, bx, bh + 0.6, bz, sdk, { n: 8, l: L_MASON })
  TT.cyl(0.72, 0.4, bx, bh + 1.06, bz, COL.iron, { n: 8, l: L_METAL, rt: 1.4, rough: 0.7 })
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + 0.5
    TT.seg(
      [bx + Math.cos(a) * 0.72, bh + 0.35, bz + Math.sin(a) * 0.72],
      [bx + Math.cos(a) * 0.96, bh + 1.22, bz + Math.sin(a) * 0.96],
      0.04,
      0.04,
      COL.iron,
      { l: L_METAL, n: 4 },
    )
  }
  TT.cyl(0.9, 0.1, bx, bh + 1.24, bz, COL.ember, { n: 8, emis: 0.5, jit: 0 })
  for (let k = 0; k < 4; k++) {
    const a = k * 1.3
    TT.seg(
      [bx + Math.cos(a) * 0.7, bh + 1.28, bz + Math.sin(a) * 0.7],
      [bx - Math.cos(a) * 0.6, bh + 1.48, bz - Math.sin(a) * 0.6],
      0.1,
      0.09,
      mulC(COL.bark, 0.7),
      { l: L_WOOD, n: 5, emis: 0.05 },
    )
  }
  clothPanel(TT, {
    x0: bx - 0.45,
    x1: bx + 0.45,
    yTop: 5.2,
    len: 2.3,
    z: bz + 1.5,
    col: COL.clothR,
    col2: mulC(COL.gold, 0.6),
    rng,
    sway: 0.45,
  })
}

export function buildKeep(B: Board) {
  const keep = keepKit(B),
    { kx, ky, oz, TG, TT, sdk, mc, mas } = keep
  mas(TG, 10.6, 0.5, 6.0, 0, -0.2, -2.9, sdk)
  for (let k = 0; k < 9; k++) mas(TG, 1.1, 0.16, 0.55, -4.4 + k * 1.1, 0.1, 0.25, mc())
  buildRuinedTower(keep, 2.3, -0.75, 1.95, 3.9, true)
  buildGateway(keep)
  buildCurtainWalls(keep)
  buildCourtyard(keep)
  buildBackTurret(keep)
  const bx = -2.6,
    bz = -0.95,
    bh = 7.3
  buildBeaconTower(keep, bx, bz, bh)
  B.structs.push({
    soup: new Soup().merge(TG, { p: [kx, ky, oz], ao: [0, 0.9, 0.7] }),
    cx: kx,
    cy: ky,
    cz: oz - 2.5,
    kind: 'keep',
  })
  B.structs.push({
    soup: new Soup().merge(TT, { p: [kx, ky, oz], ao: [0, 1.4, 0.65] }),
    cx: kx + bx,
    cy: ky,
    cz: oz + bz,
    kind: 'beaconTower',
  })
  B.beacon = { x: kx + bx, y: ky + bh + 1.45, z: oz + bz }
  B.gate = { x: kx, y: ky, z: -11.4 }
}

export function buildCave(B: Board) {
  const rng = B.rng,
    zc = B.zc,
    T = new Soup(),
    D = new Soup()
  let i0 = 0
  for (let i = 0; i < B.n; i++)
    if (B.px[i]! >= -14.6) {
      i0 = i
      break
    }
  const y0 = B.py[i0]!,
    ox = -14.5
  const rk = (r: number, x: number, y: number, z: number, o: SoupOpts = {}) =>
    T.rock(r, x, y, z, mixC(COL.stoneD, COL.stone, rng() * 0.7), o)
  for (const s of [-1, 1]) {
    rk(1.3, 0.1, 0.65, s * 2.45)
    rk(1.1, 0.2, 1.9, s * 2.3)
    rk(0.95, 0.2, 2.95, s * 1.95)
    rk(0.62, 1.0, 0.3, s * 2.15)
    rk(0.45, 1.5, 0.2, s * 1.95)
  }
  rk(1.35, 0.15, 3.65, 0, { sq: 0.55 })
  rk(1.05, 0.25, 3.55, -1.05, { sq: 0.6 })
  rk(1.05, 0.25, 3.55, 1.05, { sq: 0.6 })
  for (let k = 0; k < 4; k++)
    rk(2.3, -1.2 - k * 0.85, 4.3 + k * 0.3, rng.range(-0.6, 0.6), { sq: 0.58 })
  for (const zz of [-1.25, -0.75, -0.2, 0.35, 0.9, 1.3])
    T.cone(
      0.15 + rng() * 0.06,
      0.45 + rng() * 0.5,
      0.3 + rng() * 0.2,
      2.85,
      zz,
      mulC(COL.stoneL, 0.9),
      { n: 5, l: L_ROCK, r: [PI, 0, 0] },
    )
  if (B.bio.key === 'frost')
    for (let zz = -1.4; zz <= 1.41; zz += 0.2) {
      const h = rng.range(0.2, 0.75)
      T.cone(0.045 + 0.03 * rng(), h, 0.62 + rng() * 0.1, 2.9 - h / 2, zz, COL.ice, {
        n: 5,
        r: [PI, 0, 0],
        rough: 0.14,
        emis: 0.012,
      })
    }
  T.box(3.8, 0.2, 3.7, -1.9, 3.05, 0, COL.black, { jit: 0 })
  T.box(0.2, 3.4, 3.7, -3.45, 1.5, 0, COL.black, { jit: 0 })
  for (const s of [-1, 1])
    T.box(3.8, 3.2, 0.2, -1.9, 1.5, s * 1.82, mulC(COL.stoneD, 0.25), { l: L_ROCK, jit: 0 })
  for (const s of [-1, 1]) {
    T.seg([1.7, 0, s * 2.5], [1.78, 1.6, s * 2.55], 0.055, 0.035, COL.woodD, { l: L_WOOD })
    PROP.skull(T, 1.78, 1.72, s * 2.55, 0.17, s * 0.5 + 1.2)
  }
  const Bn = new Soup()
  PROP.bones(Bn, rng, 6)
  T.merge(Bn, { p: [2.2, 0.02, 2.2], ao: null })
  const Bn2 = new Soup()
  PROP.bones(Bn2, rng, 5)
  T.merge(Bn2, { p: [2.6, 0.02, -2.3], ao: null })
  for (const xx of [-0.35, -0.95, -1.55, -2.2, -2.85])
    D.quad([xx, 0, 1.8], [xx, 0, -1.8], [xx, 3.0, -1.8], [xx, 3.0, 1.8], WHITE, L_PLAIN, 1)
  B.structs.push({
    soup: new Soup().merge(T, { p: [ox, y0, zc], ao: null }),
    cx: ox - 1.2,
    cy: y0,
    cz: zc,
    kind: 'cave',
    extras: [{ soup: new Soup().merge(D, { p: [ox, y0, zc], ao: null }), mat: MAT.dark, order: 2 }],
  })
  B.cave = { x: ox, y: y0!, z: zc, s: Math.max(0.6, (i0 - 5) * PATH_STEP) }
}

interface ScatterCtx extends DressCtx {
  waterD: (x: number, z: number) => number
}

function scatterTools(B: Board): ScatterCtx {
  const rng = B.rng,
    placed: [number, number, number][] = [],
    H = B.heightAt
  const free = (x: number, z: number, r: number, roadMin = 0.6) => {
    if (Math.abs(x) > BH - 0.7 - r || Math.abs(z) > BH - 0.7 - r) return false
    if (B.dRoadAt(x, z) < ROAD_HALF + roadMin + r) return false
    if (B.dStrAt(x, z) < 1.5 + r) return false
    for (const p of B.pads) if (dist2(x, z, p.x, p.z) < (2.15 + r) * (2.15 + r)) return false
    if (Math.abs(x - B.kx) < 5.7 + r && z < -11.2 + r) return false
    if (x < -12.4 && Math.abs(z - B.zc) < 3.4 + r) return false
    for (const q of B.ponds)
      if (dist2(x, z, q.x, q.z) < (q.r * 1.25 + 0.9 + r) * (q.r * 1.25 + 0.9 + r)) return false
    for (const q of placed) if (dist2(x, z, q[0], q[1]) < (q[2] + r) * (q[2] + r)) return false
    return true
  }
  const waterD = (x: number, z: number) => {
    let d = B.dStrAt(x, z)
    for (const q of B.ponds) d = Math.min(d, Math.hypot(x - q.x, z - q.z) - q.r)
    return d
  }
  const slope = (x: number, z: number) =>
    Math.abs(H(x + 0.5, z) - H(x - 0.5, z)) + Math.abs(H(x, z + 0.5) - H(x, z - 0.5))
  const find = (r: number, o: DropOpts = {}): Pt2 | null => {
    for (let t = 0; t < 90; t++) {
      const x = rng.range(-BH + 1, BH - 1),
        z = rng.range(-BH + 1, BH - 1)
      if (!free(x, z, r, o.roadMin)) continue
      if (!o.steep && slope(x, z) > (o.maxSlope || 0.32)) continue
      const dr = B.dRoadAt(x, z)
      if (o.near && dr > o.near) continue
      if (o.far && dr < o.far) continue
      if (o.water && waterD(x, z) > o.water) continue
      return [x, z]
    }
    return null
  }
  const drop = (build: (T: Soup) => void, r: number, o: DropOpts = {}) => {
    const p = o.at || find(r, o)
    if (!p) return null
    const T = new Soup()
    build(T)
    B.put(T, p[0], p[1], {
      ry: o.ry === undefined ? rng() * TAU : o.ry,
      s: o.s,
      r: o.r,
      dy: o.dy,
      ao: o.ao,
    })
    placed.push([p[0], p[1], r])
    return p
  }
  const beside = (smin: number, smax: number, d: number, r: number) => {
    for (let t = 0; t < 40; t++) {
      const i = clamp(Math.round(rng.range(smin, smax) / PATH_STEP), 2, B.n - 3),
        side = rng.sign()
      const x = B.px[i]! - B.tz[i]! * side * (ROAD_HALF + d),
        z = B.pz[i]! + B.tx[i]! * side * (ROAD_HALF + d)
      if (free(x, z, r, d - r - 0.05) && slope(x, z) < 0.4)
        return [x, z, Math.atan2(B.tz[i]!, B.tx[i]!), side] as [number, number, number, number]
    }
    return null
  }
  const at = (x: number, z: number, build: (T: Soup) => void, r: number, T0?: Soup | null) => {
    if (Math.abs(x) > BH - 0.8 || Math.abs(z) > BH - 0.8) return
    const T = T0 || new Soup()
    if (!T0) build(T)
    B.put(T, x, z, { ry: rng() * TAU })
    if (r) placed.push([x, z, r])
  }
  return { B, rng, drop, find, beside, free, at, H, placed, slope, waterD }
}

function scatterLandmarks({ rng, drop }: ScatterCtx) {
  drop((T: Soup) => PROP.towerRuin(T, rng), 2.9, { far: 3.6 })
  drop((T: Soup) => PROP.well(T, rng), 1.3, { near: 5.5, far: 2.6 })
  drop((T: Soup) => PROP.statue(T), 1.2, { near: 6, far: 2.4 })
  drop((T: Soup) => PROP.ribcage(T, rng), 2.4, { far: 2.8 })
  for (let k = 0; k < 3; k++) {
    const len = rng.range(4, 7)
    drop((T: Soup) => PROP.wallRun(T, rng, len, rng.range(1.8, 3.2)), len * 0.5, { far: 1.6 })
  }
}

function scatterGraveyard({ B, rng, find, placed }: ScatterCtx) {
  const g = find(3.2, { far: 3.4 })
  if (g) {
    const ry = rng() * TAU,
      cs = Math.cos(ry),
      sn = Math.sin(ry)
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) {
        if (rng() < 0.2) continue
        const lx = (c - 1.5) * 1.15 + rng.range(-0.15, 0.15),
          lz = (r - 1) * 1.5 + rng.range(-0.15, 0.15),
          T = new Soup()
        PROP.grave(T, rng)
        B.put(T, g[0] + lx * cs + lz * sn, g[1] - lx * sn + lz * cs, {
          ry: ry + rng.range(-0.2, 0.2),
        })
      }
    for (const [lx, lz, a, len] of [
      [0, -2.5, 0, 4.6],
      [-2.8, -0.2, HPI, 4.2],
      [2.8, 0.5, HPI, 3],
    ]) {
      const T = new Soup()
      PROP.fence(T, rng, len!)
      B.put(T, g[0] + lx! * cs + lz! * sn, g[1] - lx! * sn + lz! * cs, { ry: ry + a! })
    }
    const T = new Soup()
    PROP.tree(T, rng, 3.6)
    B.put(T, g[0] + 2.3 * cs - 2.0 * sn, g[1] - 2.3 * sn - 2.0 * cs, {})
    placed.push([g[0], g[1], 3.2])
  }
}

function scatterRoadside({ B, rng, drop, beside }: ScatterCtx) {
  for (let k = 0; k < 2; k++) {
    const p = beside(10, B.L - 8, 1.25, 1.1)
    if (p)
      drop((T: Soup) => PROP.cart(T, rng, k === 1), 1.1, {
        at: p,
        ry: -p[2] + rng.range(-0.3, 0.3),
        r: k === 1 ? [0, -p[2] + 0.4, 0.22] : undefined,
      })
  }
  for (let k = 0; k < 4; k++) {
    const p = beside(8, B.L - 6, 0.75, 0.3)
    if (p) {
      const len = rng.range(2.6, 4.2)
      drop((T: Soup) => PROP.palisade(T, rng, len), 1.0, { at: p, ry: -p[2] })
    }
  }
  for (let k = 0; k < 4; k++) {
    const p = beside(8, B.L - 6, 1.0, 0.4)
    if (p) {
      const len = rng.range(2.5, 4.5)
      drop((T: Soup) => PROP.fence(T, rng, len), 1.2, { at: p, ry: -p[2] + rng.range(-0.15, 0.15) })
    }
  }
  for (let k = 0; k < 4; k++) {
    const p = beside(8, B.L - 5, 0.8, 0.25)
    if (p)
      drop((T: Soup) => PROP.banner(T, rng, k & 1 ? COL.clothR : COL.clothB), 0.3, {
        at: p,
        ry: -p[2] + HPI * p[3],
      })
  }
  {
    const p = beside(B.L * 0.3, B.L * 0.7, 0.8, 0.3)
    if (p) drop((T: Soup) => PROP.signpost(T), 0.3, { at: p, ry: -p[2] })
  }
  {
    const p = beside(12, B.L * 0.6, 1.3, 0.6)
    if (p) drop((T: Soup) => PROP.gibbet(T), 0.6, { at: p, ry: -p[2] + HPI })
  }
}

function scatterPadClutter({ B, rng, placed }: ScatterCtx) {
  for (const pad of B.pads) {
    if (rng() < 0.35) continue
    const a = rng() * TAU,
      x = pad.x + Math.cos(a) * 2.25,
      z = pad.z + Math.sin(a) * 2.25
    if (B.dRoadAt(x, z) < ROAD_HALF + 0.7 || B.dStrAt(x, z) < 1.8) continue
    const T = new Soup()
    PROP.barrel(T, 0, 0, 0, 1, rng)
    if (rng() < 0.6) PROP.barrel(T, 0.5, 0, 0.15, 0.9, rng)
    if (rng() < 0.7) PROP.crate(T, -0.1, 0, 0.55, 0.5, rng, rng())
    if (rng() < 0.4) PROP.crate(T, -0.12, 0.5, 0.55, 0.38, rng, rng())
    B.put(T, x, z, { ry: rng() * TAU })
    placed.push([x, z, 0.8])
  }
}

function scatterRemains({ B, rng, drop, free }: ScatterCtx) {
  for (let k = 0; k < 6; k++) {
    const x = B.lay.cave.x + rng.range(1.8, 7),
      z = B.zc + rng.sign() * rng.range(1.9, 5)
    if (free(x, z, 0.4, 0.2))
      drop((T: Soup) => PROP.bones(T, rng, rng.int(4, 7)), 0.5, { at: [x, z], ao: null })
  }
  for (let k = 0; k < 5; k++)
    drop((T: Soup) => PROP.bones(T, rng, rng.int(3, 5)), 0.45, { ao: null })
  for (let k = 0; k < 3; k++) drop((T: Soup) => PROP.cairn(T, rng), 0.5, {})
}

function scatterTrees({ B, rng, drop, H }: ScatterCtx) {
  const bio = B.bio
  const trees: [Pt2 | [number, number, number, number], number][] = []
  for (const [kind, cnt, h0, h1] of bio.trees)
    for (let k = 0; k < cnt; k++) {
      const h = rng.range(h0, h1),
        p = drop(
          (T: Soup) => PROP[kind](T, rng, h),
          kind === 'tree' || kind === 'charred' ? 0.55 : 0.8,
          {
            far: 1.0,
            water: kind === 'palm' && k < 6 ? 5.5 : 0,
          },
        )
      if (p && kind === 'tree') trees.push([p, h])
    }
  for (let k = 0; k < bio.webs && k < trees.length; k++) {
    const [p, h] = trees[k]!,
      y = H(p[0], p[1]),
      a = rng() * TAU,
      T = new Soup()
    PROP.web(
      T,
      [0, h * 0.42, 0],
      [Math.cos(a) * 0.9, h * 0.55, Math.sin(a) * 0.9],
      [Math.cos(a) * 0.7, h * 0.18, Math.sin(a) * 0.7],
    )
    B.put(T, p[0], p[1], { y, ao: null })
  }
}

function scatterStumpsAndRocks({ B, rng, drop }: ScatterCtx) {
  const bio = B.bio
  for (let k = 0; k < bio.stumps; k++) drop((T: Soup) => PROP.stump(T, rng), 0.4, {})
  for (let k = 0; k < bio.rocks; k++) {
    const r = rng() < 0.2 ? rng.range(0.6, 1.25) : rng.range(0.16, 0.5)
    drop((T: Soup) => T.rock(r, 0, r * 0.28, 0, mixC(COL.stoneD, COL.stone, rng())), r * 0.8, {
      steep: true,
      roadMin: 0.25,
      ao: [0, r * 0.6, 0.6],
    })
  }
}

function scatterTufts({ B, rng, slope, waterD }: ScatterCtx) {
  const bio = B.bio
  for (let k = 0; k < bio.tufts; k++) {
    const x = rng.range(-BH + 0.8, BH - 0.8),
      z = rng.range(-BH + 0.8, BH - 0.8)
    if (B.dRoadAt(x, z) < ROAD_HALF + 0.35 || waterD(x, z) < 1.1 || slope(x, z) > 0.5) continue
    if (Math.abs(x - B.kx) < 5.4 && z < -11.6) continue
    const T = new Soup()
    PROP.tuft(T, rng)
    B.put(T, x, z, { ao: null, s: rng.range(0.8, 1.5) })
  }
}

function scatterPebbles({ B, rng }: ScatterCtx) {
  for (let k = 0; k < 60; k++) {
    const i = rng.int(16, B.n - 12),
      side = rng.sign(),
      d = ROAD_HALF + rng.range(0.1, 0.45),
      x = B.px[i]! - B.tz[i]! * side * d,
      z = B.pz[i]! + B.tx[i]! * side * d
    if (B.dStrAt(x, z) < 2.4) continue
    const r = rng.range(0.08, 0.17),
      T = new Soup()
    T.rock(r, 0, r * 0.3, 0, mixC(COL.roadD, COL.stone, rng()))
    B.put(T, x, z, { ao: null })
  }
}

export function scatterProps(B: Board) {
  const ctx = scatterTools(B),
    bio = B.bio
  scatterLandmarks(ctx)
  scatterGraveyard(ctx)
  scatterRoadside(ctx)
  scatterPadClutter(ctx)
  scatterRemains(ctx)
  BIOME_DRESS[bio.key]!(ctx)
  scatterTrees(ctx)
  scatterStumpsAndRocks(ctx)
  scatterTufts(ctx)
  scatterPebbles(ctx)
}
