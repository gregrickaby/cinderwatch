import { C, HPI, PI, easeOut, makeRng, mulC, sat, smooth, vnoise } from './util'
import {
  COL,
  L_BONE,
  L_CLOTH,
  L_METAL,
  L_PLAIN,
  L_ROCK,
  L_WOOD,
  SH,
  Soup,
  gCyl,
  gDome,
  gOct,
} from './gfx'
import { PROP, clothPanel } from './props'
import { KIT, PartBatch, SPEC, _M, setBestiaryInit, xf } from './rig'
import type { Kit, RGB, RigEntity, Vec3 } from './types'

SPEC.golem = {
  hip: 0.5,
  pelvisH: 0.1,
  torsoH: 0.56,
  shX: 0.36,
  shY: 0.44,
  uArm: 0.26,
  lArm: 0.38,
  hipX: 0.15,
  uLeg: 0.22,
  lLeg: 0.24,
  stride: 0.42,
  lean: 0.1,
  stoop: 0.16,
  eyeX: 0.04,
  eyeY: 0.1,
  eyeZ: 0.16,
  top: 1.35,
}

function golemKit(cap: number) {
  const k: Kit = {},
    limb = cap * 2,
    c: RGB = [0.34, 0.34, 0.37],
    cd: RGB = [0.22, 0.22, 0.25],
    gl: RGB = [1, 0.9, 0.8],
    rk = () => ({ l: L_ROCK, jit: 0.08 })
  k.pelvis = new PartBatch(
    (S: Soup) => {
      S.rock(0.2, 0, 0, 0, cd, { sq: 0.7 })
    },
    cap,
    { rad: 0.2, shadow: false },
  )
  k.torso = new PartBatch(
    (S: Soup) => {
      S.rock(0.3, 0, 0.2, 0, c, { sq: 0.9 })
      S.rock(0.27, 0, 0.4, -0.02, c, { sq: 0.7 })
      S.rock(0.13, -0.1, 0.56, -0.12, cd, { sq: 0.9 })
      for (const s of [-1, 1]) S.rock(0.19, s * 0.33, 0.44, 0, cd, { sq: 0.8 })
      S.box(0.035, 0.26, 0.03, 0.06, 0.26, 0.28, gl, { emis: 0.1, jit: 0, r: [0, 0, 0.35] })
      S.box(0.03, 0.18, 0.03, -0.07, 0.3, 0.28, gl, { emis: 0.1, jit: 0, r: [0, 0, -0.5] })
      S.box(0.03, 0.14, 0.03, 0, 0.14, 0.27, gl, { emis: 0.1, jit: 0, r: [0, 0, 1.2] })
    },
    cap,
    { rad: 0.3 },
  )
  k.head = new PartBatch(
    (S: Soup) => {
      S.rock(0.14, 0, 0.1, 0.03, c, { sq: 0.85 })
      S.box(0.22, 0.05, 0.1, 0, 0.17, 0.1, cd, rk())
      S.box(0.15, 0.035, 0.03, 0, 0.1, 0.155, gl, { emis: 0.22, jit: 0 })
    },
    cap,
    { rad: 0.14, shadow: false },
  )
  k.uArm = new PartBatch(
    (S: Soup) => {
      S.rock(0.13, 0, -0.12, 0, c, { sq: 1.25 })
    },
    limb,
    { rad: 0.12, shadow: false },
  )
  k.lArm = new PartBatch(
    (S: Soup) => {
      S.rock(0.17, 0, -0.15, 0, c, { sq: 1.15 })
      S.rock(0.15, 0, -0.36, 0.02, cd, { sq: 0.9 })
    },
    limb,
    { rad: 0.15, shadow: false },
  )
  k.uLeg = new PartBatch(
    (S: Soup) => {
      S.rock(0.15, 0, -0.1, 0, cd, { sq: 1.1 })
    },
    limb,
    { rad: 0.13, shadow: false },
  )
  k.lLeg = new PartBatch(
    (S: Soup) => {
      S.rock(0.15, 0, -0.12, 0, c, { sq: 1.1 })
      S.box(0.24, 0.1, 0.32, 0, -0.24, 0.04, cd, rk())
    },
    limb,
    { rad: 0.13, shadow: false },
  )
  return k
}

interface GearOpts {
  rad: number
  shadow: boolean
}

function addCasterGear(I: Kit, N: GearOpts) {
  const cloth = C(0x3b3048),
    clothL = C(0x6a4a78)
  I.hood = new PartBatch(
    (S: Soup) => {
      S.add(gDome(8, 4), { s: [0.2, 0.17, 0.21], p: [0, 0.19, -0.03], c: cloth, l: L_CLOTH })
      S.box(0.34, 0.24, 0.1, 0, 0.1, -0.15, cloth, { l: L_CLOTH })
      S.box(0.3, 0.05, 0.05, 0, 0.2, 0.15, clothL, { l: L_CLOTH })
      for (const s of [-1, 1])
        S.box(0.06, 0.26, 0.2, s * 0.18, 0.1, -0.04, mulC(cloth, 0.8), { l: L_CLOTH })
    },
    12,
    N,
  )
  I.robe = new PartBatch(
    (S: Soup) => {
      S.add(gCyl(8, 0.5, true), {
        s: [0.3, 1.12, 0.27],
        p: [0, -0.12, 0],
        c: cloth,
        l: L_CLOTH,
        dbl: true,
        deform: (v) => {
          if (v.y < 0) {
            const j = 0.85 + 0.3 * vnoise(Math.atan2(v.z, v.x) * 2 + 3, 1, 7)
            v.x *= j
            v.z *= j
            v.y += (j - 1) * 0.25
          }
        },
        cf: (v) => 0.7 + 0.3 * sat(v.y / 0.56 + 0.5),
      })
      S.box(0.46, 0.1, 0.28, 0, 0.4, 0, clothL, { l: L_CLOTH })
      S.cyl(0.2, 0.05, 0, 0.02, 0, COL.rope, { n: 8 })
    },
    12,
    N,
  )
  I.staff = new PartBatch(
    (S: Soup) => {
      S.seg([0, -0.55, 0], [0, 0.95, 0], 0.028, 0.024, COL.woodD, { l: L_WOOD, n: 5 })
      for (let a = 0; a < 3; a++)
        S.seg(
          [0, 0.9, 0],
          [Math.cos(a * 2.1) * 0.09, 1.08, Math.sin(a * 2.1) * 0.09],
          0.02,
          0.008,
          COL.bone,
          { l: L_BONE, n: 4 },
        )
      S.ico(0.075, 0, 1.06, 0, [0.35, 1, 0.5], { d: 1, emis: 0.2, jit: 0 })
    },
    12,
    N,
  )
}

function addWarbandGear(I: Kit, N: GearOpts) {
  I.drum = new PartBatch(
    (S: Soup) => {
      const T = new Soup()
      T.cyl(0.2, 0.2, 0, 0, 0, C(0x7a2c24), { n: 10, l: L_WOOD })
      T.cyl(0.205, 0.03, 0, 0.1, 0, C(0xc9b28a), { n: 10 })
      T.cyl(0.212, 0.025, 0, -0.09, 0, COL.brass, { n: 10, l: L_METAL })
      T.cyl(0.212, 0.025, 0, 0.08, 0, COL.brass, { n: 10, l: L_METAL })
      S.merge(T, { p: [0, 0.1, 0.28], r: [0.5, 0, 0], ao: null })
      S.box(0.05, 0.5, 0.03, 0.05, 0.26, 0.13, COL.leather, { r: [0, 0, 0.55] })
    },
    8,
    N,
  )
  I.standard = new PartBatch(
    (S: Soup) => {
      S.seg([0, 0.1, -0.14], [0, 1.55, -0.2], 0.022, 0.018, COL.woodD, { l: L_WOOD, n: 4 })
      S.seg([-0.2, 1.42, -0.2], [0.2, 1.42, -0.2], 0.016, 0.016, COL.woodD, { l: L_WOOD, n: 4 })
      clothPanel(S, {
        x0: -0.18,
        x1: 0.18,
        yTop: 1.41,
        len: 0.56,
        z: -0.2,
        col: COL.clothR,
        col2: mulC(COL.gold, 0.6),
        rng: makeRng(21),
        sway: 0,
        nx: 3,
        ny: 5,
      })
      PROP.skull(S, 0, 1.62, -0.2, 0.07, 0)
    },
    8,
    { rad: 0.3, shadow: false },
  )
  I.stick = new PartBatch(
    (S: Soup) => {
      S.seg([0, -0.05, 0], [0, 0.3, 0], 0.02, 0.018, COL.bone, { l: L_BONE, n: 4 })
      S.ico(0.04, 0, 0.32, 0, COL.boneD, { d: 0, l: L_BONE })
    },
    8,
    N,
  )
  I.keg = new PartBatch(
    (S: Soup) => {
      const T = new Soup()
      PROP.barrel(T, 0, 0, 0, 0.8, makeRng(3))
      S.merge(T, { p: [0.215, 0.26, -0.24], r: [0, 0, HPI], ao: null })
      S.seg([0, 0.4, -0.24], [0.05, 0.52, -0.22], 0.012, 0.01, COL.rope, { n: 3 })
      S.ico(0.035, 0.05, 0.53, -0.22, COL.ember, { d: 0, emis: 0.6, jit: 0 })
      S.box(0.05, 0.5, 0.03, 0, 0.22, 0.12, COL.leather, { r: [0, 0, 0.5] })
    },
    12,
    N,
  )
}

function addMummyGear(I: Kit, N: GearOpts) {
  const wrap = C(0xcdbf9a)
  I.wraps = new PartBatch(
    (S: Soup) => {
      let k = 0
      for (const [y, w, rz] of [
        [0.12, 0.3, 0.1],
        [0.2, 0.33, -0.12],
        [0.29, 0.35, 0.08],
        [0.37, 0.37, -0.06],
      ] as [number, number, number][])
        S.box(w, 0.05, 0.25, 0, y, 0, mulC(wrap, 0.8 + 0.1 * (k++ & 1) * 3), {
          l: L_CLOTH,
          r: [0, 0, rz],
        })
      S.box(0.05, 0.3, 0.02, 0.1, -0.08, 0.12, wrap, { l: L_CLOTH, r: [0, 0, 0.15] })
    },
    12,
    N,
  )
  I.wrapHead = new PartBatch(
    (S: Soup) => {
      S.cyl(0.16, 0.07, 0, 0.26, 0, wrap, { n: 8, l: L_CLOTH })
      S.cyl(0.158, 0.05, 0, 0.09, 0.01, mulC(wrap, 0.85), { n: 8, l: L_CLOTH })
      S.box(0.04, 0.22, 0.02, 0.1, 0.06, -0.15, wrap, { l: L_CLOTH, r: [0.3, 0, 0.2] })
    },
    12,
    N,
  )
  I.crown = new PartBatch(
    (S: Soup) => {
      const g = mulC(COL.gold, 0.9)
      S.cyl(0.165, 0.07, 0, 0.3, 0, g, { n: 8, l: L_METAL, rough: 0.35, emis: 0.03 })
      for (let a = 0; a < 6; a++)
        S.cone(0.03, 0.12, Math.cos(a * 1.047) * 0.15, 0.39, Math.sin(a * 1.047) * 0.15, g, {
          n: 4,
          l: L_METAL,
          rough: 0.35,
          emis: 0.03,
        })
      for (const s of [-1, 1])
        S.box(0.05, 0.3, 0.16, s * 0.17, 0.12, -0.02, C(0x2a4a8a), { l: L_CLOTH })
      S.ico(0.03, 0, 0.31, 0.16, [0.2, 0.9, 0.8], { d: 0, emis: 0.3, jit: 0 })
    },
    2,
    N,
  )
  I.khopesh = new PartBatch(
    (S: Soup) => {
      const g = mulC(COL.gold, 0.85)
      S.box(0.04, 0.2, 0.04, 0, 0, 0, COL.leather, {})
      S.box(0.14, 0.03, 0.05, 0, 0.11, 0, g, { l: L_METAL })
      let p: [number, number] = [0.24, 0]
      for (const [y, z] of [
        [0.4, 0.03],
        [0.52, 0.1],
        [0.62, 0.2],
        [0.66, 0.32],
      ] as [number, number][]) {
        const dy = y! - p[0]!,
          dz = z! - p[1]!,
          l = Math.hypot(dy, dz)
        S.box(0.02, l + 0.02, 0.075, 0, (y! + p[0]!) / 2, (z! + p[1]!) / 2, g, {
          l: L_METAL,
          rough: 0.35,
          r: [Math.atan2(dz, dy), 0, 0],
        })
        p = [y, z]
      }
      S.box(0.02, 0.14, 0.07, 0, 0.18, 0, g, { l: L_METAL, rough: 0.35 })
    },
    2,
    N,
  )
}

function addIceClub(I: Kit) {
  I.iceclub = new PartBatch(
    (S: Soup) => {
      S.seg([0, -0.12, 0], [0, 0.5, 0], 0.045, 0.06, COL.wood, { l: L_WOOD, n: 6 })
      for (let a = 0; a < 5; a++)
        S.add(gOct(), {
          s: [0.09, 0.25, 0.09],
          p: [Math.cos(a * 1.26) * 0.07, 0.6 + (a & 1) * 0.06, Math.sin(a * 1.26) * 0.07],
          r: [Math.sin(a * 1.26) * 0.5, a, -Math.cos(a * 1.26) * 0.5],
          c: COL.ice,
          rough: 0.15,
          emis: 0.05,
        })
    },
    2,
    { rad: 0.1, shadow: false },
  )
}

function spiderKit(): Kit {
  return {
    body: new PartBatch(
      (S: Soup) => {
        const c: RGB = [0.3, 0.27, 0.27],
          cd: RGB = [0.19, 0.17, 0.18]
        S.ico(0.2, 0, 0.03, -0.2, c, { sc: [0.95, 0.8, 1.25], d: 1 })
        S.ico(0.13, 0, 0, 0.08, cd, { sc: [1, 0.72, 1.1], d: 1 })
        S.box(0.07, 0.02, 0.13, 0, 0.19, -0.2, [1, 0.25, 0.12], { emis: 0.12, jit: 0 })
        for (const s of [-1, 1]) {
          S.cone(0.025, 0.1, s * 0.045, -0.06, 0.2, C(0x1a1414), { n: 4, r: [PI - 0.5, 0, 0] })
          for (const [ex, ey, ez] of [
            [0.035, 0.06, 0.19],
            [0.075, 0.05, 0.16],
          ])
            S.box(0.022, 0.022, 0.02, s * ex!, ey!, ez!, COL.black, { jit: 0 })
        }
      },
      70,
      { rad: 0.2 },
    ),
    leg: new PartBatch(
      (S: Soup) => {
        const c: RGB = [0.2, 0.18, 0.19]
        S.seg([0, 0, 0], [0.2, 0.15, 0], 0.024, 0.02, c, { n: 4 })
        S.seg([0.2, 0.15, 0], [0.4, -0.17, 0], 0.02, 0.009, c, { n: 4 })
      },
      560,
      { rad: 0.05, shadow: false },
    ),
  }
}

function wolfKit(): Kit {
  return {
    body: new PartBatch(
      (S: Soup) => {
        const f: RGB = [0.3, 0.3, 0.33],
          fd: RGB = [0.2, 0.2, 0.23]
        S.ico(0.2, 0, 0.02, 0.16, f, { sc: [0.78, 0.95, 1.15], d: 1 })
        S.ico(0.16, 0, 0, -0.2, fd, { sc: [0.78, 0.85, 1.35], d: 1 })
        S.ico(0.1, 0, 0, 0.3, [0.42, 0.42, 0.45], { sc: [0.7, 0.7, 0.6], d: 1 })
        for (let k = 0; k < 4; k++)
          S.cone(0.045, 0.13, 0, 0.2 - k * 0.02, 0.2 - k * 0.13, fd, { n: 4, r: [-0.5, 0, 0] })
        S.seg([0, 0.08, 0.3], [0, 0.2, 0.46], 0.11, 0.085, f, { n: 6 })
        S.ico(0.105, 0, 0.24, 0.52, f, { sc: [0.9, 0.85, 1.1], d: 1 })
        S.box(0.085, 0.07, 0.17, 0, 0.21, 0.66, fd, {})
        S.box(0.04, 0.03, 0.03, 0, 0.235, 0.75, COL.black, { jit: 0 })
        S.box(0.07, 0.025, 0.14, 0, 0.16, 0.64, C(0x3a1a18), {})
        for (const s of [-1, 1]) {
          S.cone(0.035, 0.1, s * 0.065, 0.35, 0.48, fd, { n: 4 })
          S.box(0.025, 0.022, 0.02, s * 0.05, 0.27, 0.615, COL.black, { jit: 0 })
          S.box(0.012, 0.035, 0.012, s * 0.03, 0.165, 0.7, COL.bone, { jit: 0 })
        }
      },
      28,
      { rad: 0.22 },
    ),
    leg: new PartBatch(
      (S: Soup) => {
        const fd: RGB = [0.2, 0.2, 0.23]
        S.seg([0, 0, 0], [0, -0.2, -0.03], 0.055, 0.038, fd, { n: 5 })
        S.seg([0, -0.2, -0.03], [0, -0.39, 0.02], 0.034, 0.026, fd, { n: 5 })
        S.box(0.06, 0.035, 0.09, 0, -0.4, 0.04, [0.13, 0.13, 0.15], {})
      },
      112,
      { rad: 0.05, shadow: false },
    ),
    tail: new PartBatch(
      (S: Soup) => {
        S.seg([0, 0, 0], [0, -0.07, -0.3], 0.055, 0.02, [0.2, 0.2, 0.23], { n: 5 })
      },
      28,
      { rad: 0.05, shadow: false },
    ),
  }
}

function wraithKit(): Kit {
  return {
    body: new PartBatch(
      (S: Soup) => {
        const c: RGB = [0.2, 0.25, 0.32],
          cd: RGB = [0.12, 0.15, 0.2]
        S.add(gCyl(8, 0.32, true), {
          s: [0.36, 0.96, 0.36],
          p: [0, 0.5, 0],
          c,
          l: L_CLOTH,
          dbl: true,
          emis: 0.012,
          deform: (v) => {
            if (v.y < 0) {
              const j = 0.75 + 0.55 * vnoise(Math.atan2(v.z, v.x) * 2.3 + 1, 2, 9)
              v.x *= j
              v.z = v.z * j - 0.12
              v.y += (j - 1) * 0.3
            }
          },
          cf: (v) => 0.55 + 0.45 * sat(v.y / 0.48 + 0.5),
        })
        S.ico(0.22, 0, 0.9, -0.02, cd, { sc: [1.3, 0.45, 0.95], d: 1, l: L_CLOTH })
        S.add(gDome(8, 4), { s: [0.19, 0.2, 0.2], p: [0, 1.06, -0.03], c: cd, l: L_CLOTH })
        S.box(0.3, 0.22, 0.1, 0, 0.98, -0.14, cd, { l: L_CLOTH })
        S.sph(0.115, 0, 1.03, 0.05, COL.bone, {
          sc: [1, 1.05, 1],
          l: L_BONE,
          w: 7,
          h: 5,
          smooth: false,
          emis: 0.03,
        })
        S.box(0.11, 0.06, 0.08, 0, 0.93, 0.1, COL.boneD, { l: L_BONE })
        for (const s of [-1, 1])
          S.box(0.045, 0.045, 0.03, s * 0.045, 1.04, 0.15, COL.black, { jit: 0 })
      },
      30,
      { rad: 0.3 },
    ),
    arm: new PartBatch(
      (S: Soup) => {
        const c: RGB = [0.16, 0.2, 0.27]
        S.seg([0, 0, 0], [0, -0.1, 0.3], 0.075, 0.05, c, { l: L_CLOTH, n: 5 })
        for (let k = -1; k <= 1; k++)
          S.seg([k * 0.025, -0.1, 0.3], [k * 0.05, -0.16, 0.42], 0.012, 0.006, COL.bone, {
            n: 3,
            l: L_BONE,
          })
      },
      60,
      { rad: 0.08, shadow: false },
    ),
  }
}

function gargKit(): Kit {
  return {
    body: new PartBatch(
      (S: Soup) => {
        const st: RGB = [0.3, 0.31, 0.35],
          sd: RGB = [0.2, 0.21, 0.24]
        S.ico(0.17, 0, 0, 0, st, { sc: [0.9, 1.0, 1.05], d: 1, l: L_ROCK })
        S.ico(0.11, 0, 0.13, 0.17, st, { sc: [0.95, 0.9, 1.05], d: 1, l: L_ROCK })
        S.box(0.1, 0.06, 0.1, 0, 0.08, 0.27, sd, { l: L_ROCK })
        for (const s of [-1, 1]) {
          S.seg([s * 0.06, 0.2, 0.14], [s * 0.13, 0.3, 0.04], 0.03, 0.02, sd, { n: 4 })
          S.seg([s * 0.13, 0.3, 0.04], [s * 0.12, 0.36, -0.08], 0.02, 0.006, sd, { n: 4 })
          S.box(0.03, 0.03, 0.02, s * 0.045, 0.15, 0.265, COL.black, { jit: 0 })
          S.seg([s * 0.12, -0.02, 0.08], [s * 0.15, -0.16, 0.2], 0.04, 0.028, sd, { n: 4 })
          S.seg([s * 0.09, -0.1, -0.08], [s * 0.12, -0.24, 0], 0.045, 0.03, sd, { n: 4 })
        }
        S.seg([0, -0.05, -0.15], [0, -0.14, -0.42], 0.04, 0.012, sd, { n: 4 })
        S.cone(0.04, 0.08, 0, -0.15, -0.46, sd, { n: 4, r: [-HPI, 0, 0] })
      },
      24,
      { rad: 0.2 },
    ),
    wing: new PartBatch(
      (S: Soup) => {
        const c: RGB = [0.26, 0.27, 0.31],
          c2: RGB = [0.17, 0.18, 0.21],
          pts: Vec3[] = [
            [0, 0, 0.12],
            [0.3, 0.06, 0.2],
            [0.74, 0.04, 0.1],
            [0.66, 0, -0.1],
            [0.46, 0, -0.04],
            [0.36, 0, -0.24],
            [0.18, 0, -0.1],
            [0, 0, -0.18],
          ]
        for (let i = 1; i < pts.length - 1; i++) {
          S.tri(pts[0]!, pts[i + 1]!, pts[i]!, i & 1 ? c : c2, L_PLAIN, 0.9)
          S.tri(pts[0]!, pts[i]!, pts[i + 1]!, i & 1 ? c : c2, L_PLAIN, 0.9)
        }
        S.seg([0, 0, 0.12], [0.3, 0.06, 0.2], 0.03, 0.022, c2, { n: 4 })
        S.seg([0.3, 0.06, 0.2], [0.74, 0.04, 0.1], 0.022, 0.01, c2, { n: 4 })
      },
      48,
      { rad: 0.15, shadow: false },
    ),
  }
}

function wispKit(): Kit {
  return {
    core: new PartBatch(
      (S: Soup) => {
        S.ico(0.07, 0, 0, 0, [0.5, 0.5, 0.5], { d: 1, emis: 0.45, jit: 0 })
      },
      60,
      { rad: 0.07, shadow: false },
    ),
  }
}

function toadKit(): Kit {
  const tc: RGB = [0.2, 0.29, 0.15],
    tcd: RGB = [0.13, 0.2, 0.1],
    pale: RGB = [0.46, 0.46, 0.28]
  const toadLeg = (sg: number) =>
    new PartBatch(
      (S: Soup) => {
        S.seg([0, 0, 0], [sg * 0.17, 0.05, -0.1], 0.075, 0.06, tc, { n: 5 })
        S.seg([sg * 0.17, 0.05, -0.1], [sg * 0.2, -0.12, 0.08], 0.055, 0.04, tcd, { n: 5 })
        S.box(0.1, 0.03, 0.18, sg * 0.21, -0.14, 0.14, tcd, {})
      },
      40,
      { rad: 0.1, shadow: false },
    )
  return {
    body: new PartBatch(
      (S: Soup) => {
        S.ico(0.27, 0, 0.17, -0.02, tc, {
          sc: [1.1, 0.72, 1.2],
          d: 1,
          c2: [pale[0], pale[1], pale[2], (v) => smooth(0, -0.14, v.y)],
        })
        S.ico(0.19, 0, 0.2, 0.2, tc, { sc: [1.15, 0.68, 1.0], d: 1 })
        S.box(0.34, 0.02, 0.2, 0, 0.15, 0.27, [0.05, 0.06, 0.04], { jit: 0 })
        S.ico(0.12, 0, 0.08, 0.26, pale, { sc: [1.1, 0.7, 0.8], d: 1 })
        for (const s of [-1, 1]) {
          S.sph(0.075, s * 0.12, 0.33, 0.2, tcd, { w: 6, h: 4 })
          S.box(0.05, 0.05, 0.03, s * 0.125, 0.345, 0.265, COL.black, { jit: 0 })
          S.seg([s * 0.2, 0.1, 0.16], [s * 0.26, -0.02, 0.26], 0.045, 0.035, tcd, { n: 4 })
          S.box(0.08, 0.025, 0.1, s * 0.27, -0.03, 0.3, tcd, {})
        }
        for (const [x, y, z] of [
          [0.1, 0.34, -0.1],
          [-0.14, 0.31, -0.02],
          [0.02, 0.36, -0.2],
          [-0.05, 0.33, 0.05],
        ])
          S.ico(0.035, x!, y!, z!, tcd, { d: 0 })
      },
      40,
      { rad: 0.3 },
    ),
    legR: toadLeg(1),
    legL: toadLeg(-1),
  }
}

function initBestiary(I: Kit) {
  const N = { rad: 0.2, shadow: false }
  const golem = golemKit(8)
  addCasterGear(I, N)
  addWarbandGear(I, N)
  addMummyGear(I, N)
  addIceClub(I)
  return {
    golem,
    spider: spiderKit(),
    wolf: wolfKit(),
    wraith: wraithKit(),
    garg: gargKit(),
    wisp: wispKit(),
    toad: toadKit(),
  }
}

export function rigSpider(e: RigEntity) {
  const K = KIT.spider,
    s = e.scale || 1,
    fl = e.flash || 0,
    ph = e.ph,
    mv = e.mv,
    Z = [0.15, 0.08, 0, -0.08],
    A = [1.0, 0.4, -0.3, -0.9]
  const M0 = xf(
    _M[0]!,
    null,
    e.x,
    e.y + (0.19 + Math.abs(Math.sin(ph * 2)) * 0.015 * mv) * s,
    e.z,
    -(e.flinch || 0) * 0.3,
    e.yaw,
    Math.sin(ph) * 0.04 * mv,
    s,
    s,
    s,
  )
  K.body!.put(M0, fl, e.tint)
  for (let i = 0; i < 4; i++)
    for (const sd of [-1, 1]) {
      const g = (i + (sd > 0 ? 0 : 1)) & 1 ? PI : 0,
        a = A[i]! + Math.sin(ph * 2 + g) * 0.32 * mv,
        lift = Math.max(0, Math.cos(ph * 2 + g)) * 0.3 * mv
      K.leg!.put(
        xf(
          _M[1 + i * 2 + (sd > 0 ? 0 : 1)]!,
          M0,
          sd * 0.09,
          0,
          Z[i]!,
          0,
          sd > 0 ? -a : PI + a,
          lift,
        ),
        fl,
        e.tint,
      )
    }
  return M0
}
export function rigWolf(e: RigEntity) {
  const K = KIT.wolf,
    ph = e.ph,
    s = e.scale || 1,
    fl = e.flash || 0,
    mv = e.mv,
    g = Math.sin(ph * 2)
  const M0 = xf(
    _M[0]!,
    null,
    e.x,
    e.y + (0.43 + Math.abs(g) * 0.06 * mv) * s,
    e.z,
    g * 0.1 * mv - (e.flinch || 0) * 0.4,
    e.yaw,
    0,
    s,
    s,
    s,
  )
  K.body!.put(M0, fl, e.tint)
  for (let i = 0; i < 4; i++) {
    const fr = i < 2,
      sd = i & 1 ? -1 : 1,
      a = Math.sin(ph * 2 + (fr ? 0 : 2.6) + (sd > 0 ? 0 : 0.5)) * 0.85 * mv
    K.leg!.put(xf(_M[4 + i]!, M0, sd * 0.1, -0.04, fr ? 0.2 : -0.26, a, 0, 0), fl, e.tint)
  }
  K.tail!.put(
    xf(_M[8]!, M0, 0, 0.06, -0.4, -0.3 + g * 0.2 * mv, Math.sin(ph + 1) * 0.3, 0),
    fl,
    e.tint,
  )
  return M0
}
export function rigWraith(e: RigEntity) {
  const K = KIT.wraith,
    s = e.scale || 1,
    fl = e.flash || 0,
    t = SH.uTime.value + (e.lseed || 0)
  const M0 = xf(
    _M[0]!,
    null,
    e.x,
    e.y + (0.22 + Math.sin(t * 2.1) * 0.07) * s,
    e.z,
    0.16 * e.mv - (e.flinch || 0) * 0.4,
    e.yaw,
    Math.sin(t * 1.3) * 0.06,
    s,
    s,
    s,
  )
  K.body!.put(M0, fl, e.tint)
  for (const sd of [-1, 1])
    K.arm!.put(
      xf(
        _M[sd > 0 ? 1 : 2]!,
        M0,
        sd * 0.22,
        0.84,
        0.04,
        -0.25 + Math.sin(t * 1.7 + sd) * 0.22,
        sd * -0.25,
        0,
      ),
      fl,
      e.tint,
    )
  return M0
}
export function rigWisp(e: RigEntity) {
  const s = (e.scale || 1) * (1 + 0.15 * Math.sin(SH.uTime.value * 9 + (e.lseed || 0) * 5))
  const M0 = xf(_M[0]!, null, e.x, e.y, e.z, 0, e.yaw, 0, s, s, s)
  KIT.wisp.core!.put(M0, e.flash || 0, e.tint)
  return M0
}
export function rigToad(e: RigEntity) {
  const K = KIT.toad,
    s = e.scale || 1,
    h = e.hop || 0,
    fl = e.flash || 0
  let y = 0,
    pitch = 0,
    ext = 0,
    sq = 1
  if (h < 0.22) sq = 1 - 0.22 * easeOut(h / 0.22)
  else if (h < 0.62) {
    const u = (h - 0.22) / 0.4
    y = Math.sin(u * PI) * 0.5
    pitch = -0.45 * Math.cos(u * PI)
    ext = Math.sin(Math.min(1, u * 1.5) * PI)
    sq = 1.08
  } else if (h < 0.78) sq = 1 - 0.25 * Math.sin(((h - 0.62) / 0.16) * PI)
  sq *= 1 - (e.flinch || 0) * 0.2
  const M0 = xf(_M[0]!, null, e.x, e.y + (0.1 + y) * s, e.z, pitch, e.yaw, 0, s, s * sq, s)
  K.body!.put(M0, fl, e.tint)
  K.legR!.put(xf(_M[1]!, M0, 0.17, 0.06, -0.14, -ext * 0.9, 0, 0), fl, e.tint)
  K.legL!.put(xf(_M[2]!, M0, -0.17, 0.06, -0.14, -ext * 0.9, 0, 0), fl, e.tint)
  return M0
}

setBestiaryInit(initBestiary)
