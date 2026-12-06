import { C, HPI, PI, TAU, mixC, mulC, sat, vnoise } from './00-util'
import {
  COL,
  L_PLAIN,
  L_ROCK,
  L_THATCH,
  L_WOOD,
  Soup,
  _sa,
  _sb,
  _sn,
  gCyl,
  gDome,
  gOct,
} from './10-gfx'
import { BH, ROAD_HALF } from './30-layout'
import { BIOME_DRESS, PROP } from './32-props'
import type { DressCtx, RGB, Rng, Vec3 } from './types'

function ribbon(S: Soup, a: Vec3, b: Vec3, c: Vec3, d: Vec3, col: RGB, sw: number[]) {
  _sa.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  _sb.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])
  _sn.crossVectors(_sa, _sb)
  const l = _sn.length() || 1,
    nx = _sn.x / l,
    ny = _sn.y / l,
    nz = _sn.z / l,
    P = [a, b, c, d]
  for (const [order, s] of [
    [[0, 1, 2, 0, 2, 3], 1],
    [[0, 2, 1, 0, 3, 2], -1],
  ] as [number[], number][])
    for (const k of order) {
      const p = P[k]
      S.v(
        p![0],
        p![1],
        p![2],
        nx * s,
        ny * s,
        nz * s,
        col[0],
        col[1],
        col[2],
        p![0] * 0.5,
        p![1] * 0.5,
        L_PLAIN,
        0.8,
        sw[k],
        0,
      )
    }
}

Object.assign(PROP, {
  pine(S: Soup, rng: Rng, h: number) {
    const bark = mulC(COL.bark, 0.8 + 0.4 * rng()),
      lx = rng.range(-0.05, 0.05),
      lz = rng.range(-0.05, 0.05)
    S.seg([0, -0.1, 0], [lx * h, h * 0.94, lz * h], h * 0.05, h * 0.012, bark, { l: L_WOOD, n: 6 })
    const tiers = Math.round(4 + h * 0.55)
    for (let k = 0; k < tiers; k++) {
      const u = k / (tiers - 1),
        y = h * (0.2 + 0.66 * u),
        r = h * (0.33 - 0.23 * u) * rng.range(0.88, 1.1),
        hh = h * (0.3 - 0.11 * u),
        ph = rng() * TAU
      const c = mulC(mixC(COL.leaf, COL.leafL, rng() * 0.6 + u * 0.25), 0.8 + 0.35 * rng())
      S.add(gCyl(9, 0), {
        s: [r, hh, r],
        p: [lx * y + rng.range(-0.03, 0.03), y + hh * 0.5, lz * y + rng.range(-0.03, 0.03)],
        r: [rng.range(-0.07, 0.07), ph, rng.range(-0.07, 0.07)],
        c,
        l: L_THATCH,
        uvs: 0.5,
        deform: (v) => {
          if (v.y < 0) {
            const j = 0.8 + 0.4 * vnoise(Math.atan2(v.z, v.x) * 2.2 + ph, k * 3.1, 5)
            v.x *= j
            v.z *= j
            v.y -= hh * 0.25 * (j - 0.8)
          }
        },
        cf: (v) => 0.62 + 0.38 * sat(Math.hypot(v.x, v.z) / r),
        swayf: (v) => ((0.14 * Math.hypot(v.x, v.z)) / r) * (0.4 + u),
      })
    }
  },
  willow(S: Soup, rng: Rng, h: number) {
    const bark = mulC(COL.bark, 0.85 + 0.3 * rng())
    let p: Vec3 = [0, -0.1, 0],
      d: Vec3 = [rng.range(-0.25, 0.25), 1, rng.range(-0.25, 0.25)],
      r = h * 0.085
    const tips: Vec3[] = []
    for (let k = 0; k < 4; k++) {
      const l = h * rng.range(0.15, 0.2),
        q: Vec3 = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]
      S.seg(p, q, r, r * 0.8, bark, { l: L_WOOD, n: 6 })
      p = q
      r *= 0.8
      d = [d[0] + rng.range(-0.4, 0.4), 1, d[2] + rng.range(-0.4, 0.4)]
      const dl = Math.hypot(d[0], d[1], d[2])
      d = d.map((v) => v / dl) as Vec3
    }
    for (let k = 0; k < 4; k++) {
      const a = rng() * TAU + k * 1.6,
        len = h * rng.range(0.28, 0.42),
        q: Vec3 = [
          p[0] + Math.cos(a) * len * 0.8,
          p[1] + len * rng.range(0.1, 0.45),
          p[2] + Math.sin(a) * len * 0.8,
        ]
      S.seg(p, q, r, r * 0.45, bark, { l: L_WOOD, n: 5, sway: 0.12 })
      tips.push(q)
    }
    tips.push([p[0], p[1] + h * 0.08, p[2]])
    for (const t of tips)
      for (let j = 0; j < 2; j++) {
        const rb = h * rng.range(0.2, 0.29),
          c = mulC(mixC(COL.leaf, COL.leafL, rng()), 0.75 + 0.4 * rng()),
          cx = t[0] + rng.range(-0.25, 0.25),
          cy = t[1] + rng.range(-0.05, 0.3),
          cz = t[2] + rng.range(-0.25, 0.25)
        S.ico(rb, cx, cy, cz, c, {
          sc: [1.15, 0.48, 1.15],
          d: 1,
          l: L_THATCH,
          sway: 0.2,
          r: [rng.range(-0.2, 0.2), rng() * TAU, rng.range(-0.2, 0.2)],
          cf: (v) => 0.6 + 0.4 * sat(v.y / (rb * 0.5) + 0.5),
        })
        for (let s = 0; s < 7; s++) {
          const a = rng() * TAU,
            rad = rb * rng.range(0.45, 1.05),
            x = cx + Math.cos(a) * rad,
            z = cz + Math.sin(a) * rad,
            len = rng.range(0.5, 1.5),
            y0 = cy - rb * 0.1,
            wa = rng() * TAU,
            wx = Math.cos(wa) * 0.045,
            wz = Math.sin(wa) * 0.045,
            cc = mulC(mixC(COL.leaf, COL.leafL, rng()), 0.6 + 0.3 * rng())
          ribbon(
            S,
            [x - wx, y0, z - wz],
            [x + wx, y0, z + wz],
            [x + wx * 0.4, y0 - len, z + wz * 0.4],
            [x - wx * 0.4, y0 - len, z - wz * 0.4],
            cc,
            [0.2, 0.2, 0.95, 0.95],
          )
        }
      }
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + rng()
      S.seg(
        [Math.cos(a) * h * 0.04, h * 0.17, Math.sin(a) * h * 0.04],
        [Math.cos(a) * h * 0.22, -0.1, Math.sin(a) * h * 0.22],
        h * 0.03,
        h * 0.018,
        bark,
        { l: L_WOOD, n: 5 },
      )
    }
  },
  charred(S: Soup, rng: Rng, h: number) {
    PROP.tree(S, rng, h, {
      bark: mulC(COL.bark, 0.7 + 0.3 * rng()),
      tip: [0.6, 0.16, 0.03],
      tipEmis: 0.09,
    })
  },
  palm(S: Soup, rng: Rng, h: number) {
    const bark = mulC(C(0x6a5238), 0.85 + 0.3 * rng()),
      a0 = rng() * TAU,
      bend = rng.range(0.1, 0.3),
      N = 7
    let p: Vec3 = [0, -0.1, 0]
    for (let k = 0; k < N; k++) {
      const u = (k + 1) / N,
        off = bend * h * u * u,
        q: Vec3 = [Math.cos(a0) * off, h * u, Math.sin(a0) * off],
        r = h * (0.052 - 0.02 * u)
      S.seg(p, q, r * (k & 1 ? 1.1 : 1), r * 0.9, mulC(bark, k & 1 ? 0.82 : 1.05), {
        l: L_WOOD,
        n: 6,
        sway: u > 0.6 ? 0.06 : 0,
      })
      p = q
    }
    const top = p,
      nf = rng.int(8, 10)
    for (let f = 0; f < nf; f++) {
      const a = (f / nf) * TAU + rng.range(-0.25, 0.25),
        len = h * rng.range(0.34, 0.46),
        up = rng.range(0.2, 0.62),
        c = mulC(mixC(COL.leaf, COL.leafL, rng()), 0.8 + 0.4 * rng()),
        M = 5
      let prev: { c: Vec3; l: Vec3; r: Vec3; sw: number } | null = null
      for (let k = 0; k <= M; k++) {
        const u = k / M,
          out = len * u,
          y = top[1] + len * (up * u - 0.95 * u * u),
          cx = top[0] + Math.cos(a) * out,
          cz = top[2] + Math.sin(a) * out,
          w = len * 0.2 * Math.sin(Math.min(1, u * 1.1 + 0.1) * PI) + 0.015,
          sx = -Math.sin(a) * w,
          sz = Math.cos(a) * w,
          sw = 0.2 + 0.8 * u
        const cur: { c: Vec3; l: Vec3; r: Vec3; sw: number } = {
          c: [cx, y, cz],
          l: [cx + sx, y - w * 0.6, cz + sz],
          r: [cx - sx, y - w * 0.6, cz - sz],
          sw,
        }
        if (prev) {
          ribbon(S, prev.c, cur.c, cur.l, prev.l, c, [prev.sw, sw, sw, prev.sw])
          ribbon(S, prev.c, prev.r, cur.r, cur.c, mulC(c, 0.8), [prev.sw, prev.sw, sw, sw])
        }
        prev = cur
      }
    }
    for (let k = 0; k < 3; k++)
      S.ico(
        h * 0.03,
        top[0] + rng.range(-0.12, 0.12),
        top[1] - 0.1,
        top[2] + rng.range(-0.12, 0.12),
        C(0x3a2a1c),
        { d: 0 },
      )
  },
  cactus(S: Soup, rng: Rng) {
    const c = mulC(C(0x4f6a3c), 0.8 + 0.3 * rng()),
      hh = rng.range(1.0, 1.9),
      r = 0.17
    S.cyl(r, hh, 0, hh / 2 - 0.05, 0, c, { n: 7 })
    S.sph(r, 0, hh - 0.05, 0, c, { sc: [1, 0.8, 1], w: 7, h: 4 })
    for (let k = 0, n = rng.int(0, 3); k < n; k++) {
      const a = rng() * TAU,
        y = hh * rng.range(0.35, 0.6),
        l = rng.range(0.26, 0.4),
        up = rng.range(0.3, 0.7),
        x = Math.cos(a) * l,
        z = Math.sin(a) * l
      S.seg([0, y, 0], [x, y + 0.04, z], r * 0.62, r * 0.62, c, { n: 6 })
      S.seg([x, y, z], [x, y + up, z], r * 0.62, r * 0.58, c, { n: 6 })
      S.sph(r * 0.6, x, y + up, z, c, { w: 6, h: 4 })
    }
    if (rng() < 0.4) S.ico(0.06, 0, hh + 0.1, 0, C(0xe86a8a), { d: 0, emis: 0.03 })
  },
  reeds(S: Soup, rng: Rng) {
    for (let k = 0, n = rng.int(5, 9); k < n; k++) {
      const x = rng.range(-0.3, 0.3),
        z = rng.range(-0.3, 0.3),
        hh = rng.range(0.6, 1.35),
        lx = rng.range(-0.18, 0.18),
        lz = rng.range(-0.18, 0.18),
        c = mulC(mixC(COL.tuftA, COL.tuftB, rng()), 0.8 + 0.4 * rng())
      S.seg([x, -0.08, z], [x + lx * 0.4, hh * 0.5, z + lz * 0.4], 0.022, 0.018, c, {
        n: 3,
        jit: 0,
      })
      S.seg([x + lx * 0.4, hh * 0.5, z + lz * 0.4], [x + lx, hh, z + lz], 0.018, 0.008, c, {
        n: 3,
        sway: 0.5,
        jit: 0,
      })
      if (rng() < 0.45)
        S.seg(
          [x + lx * 0.8, hh * 0.8, z + lz * 0.8],
          [x + lx * 1.02, hh * 1.02, z + lz * 1.02],
          0.042,
          0.038,
          C(0x4a3220),
          { n: 5, sway: 0.5 },
        )
    }
  },
  lily(S: Soup, rng: Rng) {
    for (let k = 0, n = rng.int(2, 4); k < n; k++) {
      const x = rng.range(-0.4, 0.4),
        z = rng.range(-0.4, 0.4),
        r = rng.range(0.13, 0.26)
      S.cyl(r, 0.012, x, 0.006, z, mulC(mixC(COL.leaf, COL.leafL, rng()), 1.1 + 0.4 * rng()), {
        n: 7,
        jit: 0.05,
        r: [0, rng() * TAU, 0],
      })
      if (rng() < 0.3)
        S.ico(0.05, x + r * 0.3, 0.05, z, C(0xe8c8d8), { d: 0, emis: 0.03, sc: [1, 0.7, 1] })
    }
  },
  shroom(S: Soup, rng: Rng) {
    const col = rng() < 0.5 ? C(0x4fe0c0) : C(0x7fd0ff)
    for (let k = 0, n = rng.int(3, 6); k < n; k++) {
      const x = rng.range(-0.3, 0.3),
        z = rng.range(-0.3, 0.3),
        hh = rng.range(0.14, 0.44),
        r = hh * rng.range(0.45, 0.7)
      S.cyl(r * 0.22, hh, x, hh / 2, z, C(0xb8c8b8), { n: 5, emis: 0.02 })
      S.add(gDome(7, 3), {
        s: [r, r * 0.7, r],
        p: [x, hh - r * 0.1, z],
        c: mulC(col, 0.5),
        emis: 0.075,
        jit: 0.1,
        smooth: true,
      })
    }
  },
  log(S: Soup, rng: Rng) {
    const len = rng.range(1.5, 2.6),
      r = rng.range(0.14, 0.2),
      bark = mulC(COL.bark, 0.9 + 0.4 * rng())
    S.seg([-len / 2, r * 0.8, 0], [len / 2, r * 0.9, 0], r, r * 0.85, bark, { l: L_WOOD, n: 7 })
    for (const s of [-1, 1])
      S.cyl(
        r * (s < 0 ? 0.98 : 0.83),
        0.02,
        (s * len) / 2,
        r * (s < 0 ? 0.8 : 0.9),
        0,
        mulC(COL.woodL, 0.7),
        { n: 7, l: L_WOOD, r: [0, 0, HPI] },
      )
    for (let k = 0; k < 2; k++) {
      const x = rng.range(-len * 0.3, len * 0.3),
        a = rng.range(-1, 1)
      S.seg(
        [x, r, 0],
        [x + rng.range(-0.15, 0.15), r + 0.35 * Math.cos(a), 0.35 * Math.sin(a)],
        r * 0.35,
        r * 0.2,
        bark,
        { l: L_WOOD, n: 5 },
      )
    }
  },
  basalt(S: Soup, rng: Rng) {
    const n = rng.int(5, 10),
      R = 0.3,
      G = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0.5, 0.87],
        [-0.5, 0.87],
        [0.5, -0.87],
        [-0.5, -0.87],
        [1.5, 0.87],
        [-1.5, -0.87],
        [0, 1.73],
      ]
    for (let k = 0; k < n; k++) {
      const q = G[k],
        hh = rng.range(0.35, 2.2) * (k < 3 ? 1.25 : 0.8),
        c = mulC(mixC(COL.stoneD, COL.stone, rng() * 0.7), 0.8 + 0.3 * rng())
      S.cyl(R * 1.04, hh, q![0]! * R * 1.75, hh / 2 - 0.1, q![1]! * R * 1.75, c, {
        n: 6,
        l: L_ROCK,
        r: [0, PI / 6, 0],
        grad: [-hh / 2, hh * 0.1, 0.65],
      })
      S.cyl(R * 0.9, 0.05, q![0]! * R * 1.75, hh - 0.08, q![1]! * R * 1.75, mulC(c, 1.3), {
        n: 6,
        l: L_ROCK,
        r: [0, PI / 6, 0],
      })
    }
  },
  spire(S: Soup, rng: Rng, hh: number, cols: RGB[]) {
    let y = 0,
      r = hh * rng.range(0.2, 0.28),
      x = 0,
      z = 0,
      k = rng.int(0, 3)
    while (y < hh && r > 0.12) {
      S.rock(r, x, y + r * 0.4, z, mulC(cols[k % cols.length]!, 0.8 + 0.3 * rng()), {
        sq: 0.62,
        d: 1,
      })
      y += r * 0.78
      r *= rng.range(0.8, 0.93)
      x += rng.range(-0.08, 0.08)
      z += rng.range(-0.08, 0.08)
      k++
    }
  },
  vent(S: Soup, rng: Rng) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + rng() * 0.3,
        r = rng.range(0.2, 0.34)
      S.rock(
        r,
        Math.cos(a) * 0.52,
        r * 0.3,
        Math.sin(a) * 0.52,
        mulC(mixC(COL.stoneD, COL.stone, rng()), 0.8),
        { sq: 0.8 },
      )
    }
    S.cyl(0.4, 0.06, 0, 0.09, 0, [0.8, 0.22, 0.03], { n: 8, emis: 0.3, jit: 0 })
  },
  jar(S: Soup, rng: Rng) {
    const c = mulC(C(0x9a5a3c), 0.8 + 0.35 * rng()),
      s = rng.range(0.8, 1.25)
    S.cyl(0.2 * s, 0.22 * s, 0, 0.11 * s, 0, c, { n: 8, rt: 0.62 })
    S.cyl(0.2 * s, 0.2 * s, 0, 0.32 * s, 0, c, { n: 8, rt: 1.0 })
    S.cyl(0.2 * s, 0.14 * s, 0, 0.49 * s, 0, c, { n: 8, rt: 2.0 })
    S.cyl(0.09 * s, 0.1 * s, 0, 0.6 * s, 0, mulC(c, 0.9), { n: 8, rt: 1.25 })
    S.cyl(0.105 * s, 0.02 * s, 0, 0.655 * s, 0, COL.black, { n: 8, jit: 0 })
  },
  icicles(S: Soup, rng: Rng, len: number, n: number, maxH: number) {
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n) * len - len / 2 + rng.range(-0.05, 0.05),
        h = rng.range(0.15, maxH) * (rng() < 0.2 ? 1.5 : 1)
      S.cone(0.04 + 0.035 * rng(), h, x, -h / 2, rng.range(-0.04, 0.04), COL.ice, {
        n: 5,
        r: [PI, 0, 0],
        rough: 0.14,
        emis: 0.012,
        jit: 0.1,
      })
    }
  },
  drift(S: Soup, _rng: Rng, r: number, col: RGB) {
    S.ico(r, 0, r * 0.04, 0, col, {
      sc: [1.25, 0.3, 0.85],
      d: 2,
      smooth: true,
      rough: 0.75,
      jit: 0.03,
    })
  },
  crystal(S: Soup, rng: Rng, col: RGB, emis: number) {
    for (let k = 0, n = rng.int(3, 6); k < n; k++) {
      const hh = rng.range(0.3, 0.9) * (k ? 0.7 : 1.25),
        a = rng() * TAU,
        d = k ? rng.range(0.12, 0.32) : 0
      S.add(gOct(), {
        s: [hh * 0.22, hh, hh * 0.22],
        p: [Math.cos(a) * d, hh * 0.5, Math.sin(a) * d],
        r: [rng.range(-0.4, 0.4), rng() * TAU, rng.range(-0.4, 0.4)],
        c: mulC(col, 0.8 + 0.4 * rng()),
        rough: 0.12,
        emis,
      })
    }
  },
})

Object.assign(BIOME_DRESS, {
  ashen(X: DressCtx) {
    for (let k = 0; k < 3; k++) X.drop((T: Soup) => PROP.log(T, X.rng), 0.9, { far: 1.2 })
  },
  frost(X: DressCtx) {
    const { B, rng, drop } = X,
      snow = B.bio.coverCol
    for (let k = 0; k < 30; k++) {
      const r = rng.range(0.5, 1.25)
      drop((T: Soup) => PROP.drift(T, rng, r, snow), r * 0.35, {
        roadMin: 0.5,
        ao: null,
        steep: true,
      })
    }
    for (const q of B.ponds)
      for (let k = 0; k < 2; k++) {
        const a = rng() * TAU,
          d = q.r + rng.range(0.9, 1.3)
        X.at(
          q.x + Math.cos(a) * d,
          q.z + Math.sin(a) * d,
          (T: Soup) => PROP.crystal(T, rng, COL.ice, 0.03),
          0.5,
        )
      }
    for (let k = 0; k < 5; k++)
      drop((T: Soup) => PROP.crystal(T, rng, COL.ice, 0.03), 0.5, { water: 3.2 })
    for (let k = 0; k < 2; k++) drop((T: Soup) => PROP.log(T, rng), 0.9, { far: 1.2 })
    if (B.ponds[0])
      B.env.push({
        x: B.ponds[0].x,
        y: B.ponds[0].y + 0.9,
        z: B.ponds[0].z,
        c: 0x7fc8ff,
        I: 6,
        d: 7,
      })
  },
  fen(X: DressCtx) {
    const { B, rng, drop } = X
    for (let k = 0; k < 52; k++) {
      const u = rng.int(2, B.SP.length - 2),
        a = B.SP[u - 1],
        b = B.SP[u + 1],
        dx = b![0] - a![0],
        dz = b![1] - a![1],
        l = Math.hypot(dx, dz) || 1,
        off = rng.sign() * rng.range(0.95, 1.9),
        x = B.SP[u]![0] - (dz / l) * off,
        z = B.SP[u]![1] + (dx / l) * off
      if (Math.abs(x) > BH - 0.8 || Math.abs(z) > BH - 0.8 || B.dRoadAt(x, z) < ROAD_HALF + 0.9)
        continue
      X.at(x, z, (T: Soup) => PROP.reeds(T, rng), 0)
    }
    for (const q of B.ponds) {
      for (let k = 0; k < 9; k++) {
        const a = rng() * TAU,
          d = q.r * rng.range(0.75, 1.2)
        X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, (T: Soup) => PROP.reeds(T, rng), 0)
      }
      for (let k = 0; k < 4; k++) {
        const a = rng() * TAU,
          d = q.r * rng.range(0, 0.55),
          T = new Soup()
        PROP.lily(T, rng)
        B.put(T, q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, { y: q.y + 0.012, ao: null })
      }
    }
    const sh = []
    for (let k = 0; k < 16; k++) {
      const p = drop((T: Soup) => PROP.shroom(T, rng), 0.35, { ao: null })
      if (p) sh.push(p)
    }
    for (let k = 0; k < Math.min(2, sh.length); k++)
      B.env.push({
        x: sh[k]![0],
        y: X.H(sh[k]![0], sh[k]![1]) + 0.7,
        z: sh[k]![1],
        c: 0x45e0b8,
        I: 5,
        d: 6,
      })
    for (let k = 0; k < 5; k++) drop((T: Soup) => PROP.log(T, rng), 0.9, { far: 1.2 })
  },
  ember(X: DressCtx) {
    const { B, rng, drop } = X,
      cols = [COL.stoneD, COL.stone, C(0x5a2a22), COL.stoneD]
    for (let k = 0; k < 9; k++) drop((T: Soup) => PROP.basalt(T, rng), 1.0, { far: 1.4 })
    for (let k = 0; k < 6; k++) {
      const hh = rng.range(2.0, 4.2)
      drop((T: Soup) => PROP.spire(T, rng, hh, cols), hh * 0.28, { far: 1.6, steep: true })
    }
    for (let k = 0; k < 4; k++) {
      const p = drop((T: Soup) => PROP.vent(T, rng), 0.8, { far: 2.2 })
      if (p)
        B.fires.push({
          x: p[0],
          y: X.H(p[0], p[1]) + 0.12,
          z: p[1],
          size: 0.5,
          fx: { layers: 0, smoke: 1.3, embers: 1.1, glow: 0.55 },
        })
    }
    B.env.push({
      x: B.bridge.x,
      y: B.wlc + 0.55,
      z: B.bridge.z,
      c: 0xff5a1e,
      I: 44,
      d: 9,
      flick: 1,
    })
    if (B.ponds[0]) {
      const q = B.ponds[0]
      B.env.push({ x: q.x, y: q.y + 0.7, z: q.z, c: 0xff5a1e, I: 40, d: 9, flick: 1 })
    }
    if (B.fallAt)
      B.env.push({
        x: B.fallAt.x - B.fallAt.ox * 1.2,
        y: B.fallAt.y + 0.6,
        z: B.fallAt.z - B.fallAt.oz * 1.2,
        c: 0xff5a1e,
        I: 36,
        d: 8,
        flick: 1,
      })
  },
  dunes(X: DressCtx) {
    const { B, rng, drop } = X,
      cols = B.bio.strata.map((h) => C(h))
    for (let k = 0; k < 11; k++) drop((T: Soup) => PROP.cactus(T, rng), 0.4, { far: 0.9 })
    for (let k = 0; k < 6; k++) {
      const hh = rng.range(2.2, 4.6)
      drop((T: Soup) => PROP.spire(T, rng, hh, cols), hh * 0.28, { far: 1.6, steep: true })
    }
    for (const q of B.ponds) {
      for (let k = 0; k < 4; k++) {
        const a = rng() * TAU,
          d = q.r + rng.range(1.1, 1.9),
          h = rng.range(3, 4.4)
        X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, (T: Soup) => PROP.palm(T, rng, h), 0.5)
      }
      for (let k = 0; k < 7; k++) {
        const a = rng() * TAU,
          d = q.r * rng.range(0.8, 1.2)
        X.at(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, (T: Soup) => PROP.reeds(T, rng), 0)
      }
    }
    for (const pad of B.pads) {
      if (rng() < 0.5) continue
      const a = rng() * TAU,
        x = pad.x + Math.cos(a) * 2.3,
        z = pad.z + Math.sin(a) * 2.3
      if (!X.free(x, z, 0.5, 0.3)) continue
      const T = new Soup()
      PROP.jar(T, rng)
      if (rng() < 0.7) {
        const J = new Soup()
        PROP.jar(J, rng)
        T.merge(J, { p: [0.42, 0, 0.1] })
      }
      if (rng() < 0.4) {
        const J = new Soup()
        PROP.jar(J, rng)
        T.merge(J, { p: [0.15, 0, 0.45], r: [1.3, rng() * 3, 0] })
      }
      X.at(x, z, () => T, 0.7, T)
    }
  },
})
