import type { RewardKey, RewardMode, Rewards } from './rewards'
import type { CommandScore } from './command-score'
import type * as THREE from 'three'
import type { makeRng } from './util'
import type { Soup } from './gfx'
import type { PartBatch } from './rig'
import type { Tower } from './towers'
import type { JamState } from './jam'

export type RGB = [number, number, number]
export type Vec3 = [number, number, number]
export type Rng = ReturnType<typeof makeRng>

export interface Challenge {
  name: string
  wave: number
}

export interface GeoData {
  pos: ArrayLike<number>
  nrm: ArrayLike<number>
}

export type TriPt = [number, number, number] | [number, number, number, RGB]

export interface SoupOpts {
  s?: number | Vec3
  p?: Vec3
  c?: RGB
  q?: THREE.Quaternion
  r?: Vec3
  ro?: THREE.EulerOrder
  jit?: number
  l?: number
  rough?: number
  sway?: number
  emis?: number
  uvs?: number
  smooth?: boolean
  deform?: (v: THREE.Vector3) => void
  grad?: Vec3
  cf?: (v: THREE.Vector3) => number
  swayf?: (v: THREE.Vector3) => number
  c2?: [number, number, number, (v: THREE.Vector3) => number]
  dbl?: boolean
  n?: number
  rt?: number
  open?: boolean
  rz?: number
  sc?: Vec3
  d?: number
  w?: number
  h?: number
  sq?: number
}

export interface SoupMergeOpts {
  p?: Vec3
  s?: number
  q?: THREE.Quaternion
  r?: Vec3
  ry?: number
  tint?: Vec3
  ao?: Vec3 | null
}

export interface RTargets {
  scene: THREE.WebGLRenderTarget
  atmo: THREE.WebGLRenderTarget
  dof: THREE.WebGLRenderTarget
  bA: THREE.WebGLRenderTarget
  bA2: THREE.WebGLRenderTarget
  bB: THREE.WebGLRenderTarget
  bB2: THREE.WebGLRenderTarget
  final: THREE.WebGLRenderTarget
}

export interface RMats {
  atmo: THREE.ShaderMaterial
  dof: THREE.ShaderMaterial
  bright: THREE.ShaderMaterial
  blur: THREE.ShaderMaterial
  comp: THREE.ShaderMaterial
  up: THREE.ShaderMaterial
}

export interface RState {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  cam: THREE.OrthographicCamera
  canvas: HTMLCanvasElement
  dw: number
  dh: number
  iw: number
  ih: number
  maxIH: number
  maxPix: number
  quality: number
  cssW: number
  cssH: number
  safe: [number, number, number, number]
  lite: number
  opt: boolean
  viewH: number
  fitW: number
  fitTall: number
  shiftY: number
  px: number
  sub: THREE.Vector2
  ditherOfs: THREE.Vector2
  focusZ: number
  fade: number
  exposure: number
  rt: RTargets
  mats: RMats
  NL: number
  lightPos: THREE.Vector3[]
  lightCol: THREE.Vector3[]
  dpr?: number
  hudTop?: number
  viewW?: number
  dofScale?: number
  dofD?: number
  frameDt?: number
  fpsText?: string
}

export type Pt2 = [number, number]

export interface LayoutPad {
  x: number
  z: number
  s: number
  side: number
  cov: number
}

export interface StreamCross {
  i: number
  j: number
  s: number
  x: number
  z: number
  rel: number
  ra: number
}

export interface Road {
  poly: Pt2[]
  L: number
  zc: number
  kx: number
  way: Pt2[]
}

export interface Stream {
  pts: Pt2[]
  cross: StreamCross
  src: Pt2
  front: boolean
}

export interface Layout {
  seed: number
  pts: Pt2[]
  L: number
  cave: { x: number; z: number }
  gate: { x: number; z: number }
  kx: number
  stream: Pt2[]
  cross: StreamCross
  streamFront: boolean
  pads: LayoutPad[]
  mirrored: boolean
}

export type Vec4 = [number, number, number, number]

export interface WeatherDef {
  n: [number, number]
  velA: Vec3
  swayA: [number, number]
  sizeA: [number, number]
  colA: Vec4
  alA: Vec3
  yA: [number, number]
  velB: Vec3
  swayB: [number, number]
  sizeB: [number, number]
  colB: Vec4
  alB: Vec3
  yB: [number, number]
  amb: Vec3
}

export interface Biome {
  key: string
  name: string
  col: Record<string, number>
  strata: number[]
  hemi: Vec3
  moon: [number, number]
  fill: [number, number]
  moonPos: Vec3
  clear: Vec3
  mistAmb: Vec3
  mist: Vec4
  sky: Vec3
  lift: Vec3
  sat: number
  expo: number
  sprAmb: Vec3
  cover: Vec4
  coverCol: Vec3
  coverP: Vec4
  wat: Vec4
  watA: Vec3
  watB: Vec3
  fall: Vec4
  fallA: Vec3
  fallB: Vec3
  spray: string
  relief: Vec4
  puddles: number
  ponds: number
  sway: number
  wind: number
  wx: WeatherDef
  mobs: Record<string, number>
  early: Record<string, number>
  boss: string[]
  tints: Record<string, Vec3>
  wispHex: number
  trees: [TreeKind, number, number, number][]
  stumps: number
  rocks: number
  tufts: number
  webs: number
  beacon?: number
  vein?: number
  bankGlow?: number
}

export interface Look {
  hs: number[]
  hg: number[]
  hi: number[]
  mc: number[]
  mi: number[]
  fc: number[]
  fi: number[]
  clear: number[]
  mAmb: number[]
  mist: number[]
  sky: number[]
  lift: number[]
  grade: number[]
  amb: number[]
  wamb: number[]
}

export interface XYZ {
  x: number
  y: number
  z: number
}

export interface XZ {
  x: number
  z: number
}

export interface Pad {
  x: number
  z: number
  s: number
  cov: number
  y: number
  y0: number
  tower: Tower | null
  face: number
}

export interface Pond {
  x: number
  z: number
  r: number
  y: number
}

export interface Extra {
  soup: Soup
  mat: THREE.Material
  order?: number
}

export interface Chunk {
  i: number
  j: number
  soup: Soup
  water: Soup
  cx: number
  cz: number
  extras: Extra[]
  kind: string
}

export interface Struct {
  soup: Soup
  cx: number
  cy: number
  cz: number
  kind: string
  extras?: Extra[]
}

export interface FireFx {
  layers: number
  smoke: number
  embers: number
  glow: number
}

export interface Fire {
  x: number
  y: number
  z: number
  size: number
  type?: string
  fx?: FireFx
}

export interface EnvLight {
  x: number
  y: number
  z: number
  c: number
  I: number
  d: number
  flick?: number
}

export interface Piece {
  vy?: number
  dusted?: boolean
  set?: boolean
  mesh: THREE.Mesh
  cx: number
  cy: number
  cz: number
  kind: string
  t: number
  delay: number
  spin: THREE.Vector3
}

export interface FallAt {
  x: number
  y: number
  z: number
  ox: number
  oz: number
  w: number
  ext: number
  v0: number
}

export interface PutOpts {
  y?: number
  dy?: number
  ry?: number
  r?: Vec3
  s?: number
  tint?: Vec3
  ao?: Vec3 | null
}

export interface Board {
  flames?: Flame[]
  beaconFlame?: Flame
  igniteAt?: number
  lit?: boolean
  seed: number
  index: number
  lay: Layout
  L: number
  n: number
  px: Float32Array
  pz: Float32Array
  py: Float32Array
  tx: Float32Array
  tz: Float32Array
  pads: Pad[]
  kx: number
  zc: number
  keepY: number
  heightAt: (x: number, z: number) => number
  hAt: (x: number, z: number) => number
  chunks: Chunk[]
  structs: Struct[]
  fires: Fire[]
  glows: XZ[]
  chunkAt: (x: number, z: number) => Chunk
  rng: Rng
  sd: number
  bio: Biome
  ponds: Pond[]
  env: EnvLight[]
  dRoadAt: (x: number, z: number) => number
  dStrAt: (x: number, z: number) => number
  cross: StreamCross
  ci0: number
  wlc: number
  swl: Float32Array
  SP: Pt2[]
  fallAt: FallAt | null
  mirrored: boolean
  put: (T: Soup, x: number, z: number, o?: PutOpts) => void
  pieces: Piece[]
  group: THREE.Group
  topAt: (x: number, z: number) => number
  casterTris: number
  casterAll: number
  caster: THREE.Mesh
  ax: Float32Array
  az: Float32Array
  soupsDone: boolean
  bridge: { x: number; z: number; y: number }
  beacon: { x: number; y: number; z: number }
  gate: { x: number; y: number; z: number }
  cave: { x: number; y: number; z: number; s: number }
}

export interface MatSet {
  world: THREE.MeshStandardMaterial
  inst: THREE.MeshStandardMaterial
  water: THREE.MeshStandardMaterial
  dark: THREE.MeshBasicMaterial
  caster: THREE.MeshBasicMaterial
  fall: THREE.ShaderMaterial
}

export interface PathOut {
  x: number
  y: number
  z: number
  tx: number
  tz: number
}

export interface Emitter {
  x: number
  y: number
  z: number
  r: number
  g: number
  b: number
  I: number
  range: number
  on: number
  alive: boolean
  seed: number
  spot: boolean
  dx: number
  dz: number
  fl: number
  _spot: number
}

export interface SpotSlot {
  l: THREE.SpotLight
  owner: Emitter | null
  fade: number
  want: Emitter | null
}

export interface FlashSlot {
  l: THREE.PointLight
  t: number
  dur: number
  i0: number
}

export interface TorchCand {
  alive: boolean
  lI: number
  lx: number
  ly: number
  lz: number
  lCol?: number
  lseed?: number
  _ls?: number
}

export interface TorchSlot {
  l: THREE.PointLight
  owner: TorchCand | null
  cur: number
  releasing?: boolean
}

export interface LightState {
  beaconPos?: { x: number; y: number; z: number }
  hemi: THREE.HemisphereLight
  moon: THREE.DirectionalLight
  fill: THREE.DirectionalLight
  beacon: THREE.PointLight
  spots: SpotSlot[]
  towers: THREE.PointLight[]
  flashes: FlashSlot[]
  torches: TorchSlot[]
  env: THREE.PointLight[]
  envSrc: EnvLight[]
  envK: number
  beaconBase: number
  beaconMul: number
  beaconLevel: number
  bp: THREE.Vector3
  tick: number
  shadowsAt: number
  beaconGutter: number
  beaconOn: number
  cold: number
  emitters: (Emitter | null)[]
  spotTimer: number
}

export interface FxPartOpts {
  grav?: number
  drag?: number
  streak?: number
  rise?: number
  bounce?: number
  wob?: number
}

export interface FxPart {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  max: number
  size: number
  r: number
  g: number
  b: number
  grav: number
  drag: number
  streak: number
  rise: number
  bounce: number
  seed: number
  wob: number
}

export interface FxSmokeOpts {
  drag?: number
  rise?: number
}

export interface FxSmoke {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  max: number
  size: number
  grow: number
  r: number
  g: number
  b: number
  a: number
  drag: number
  seed: number
  rise: number
}

export interface FxSparkOpts {
  lo?: number
  hi?: number
  life?: number
  size?: number
  grav?: number
}

export interface FxDustOpts {
  c?: RGB
  speed?: number
  up?: number
  life?: number
  a?: number
}

export interface FxTimedOpts {
  rot?: number
  ground?: boolean
  grow?: number
  anchor?: number
}

export interface FxTimed {
  type: number
  x: number
  y: number
  z: number
  w: number
  h: number
  r: number
  g: number
  b: number
  a: number
  life: number
  max: number
  rot: number
  ground: number
  grow: number
  seed: number
  anchor: number
}

export interface FxBolt {
  a: Vec3
  b: Vec3
  life: number
  max: number
  col: Vec3
  width: number
  seed: number
  re: number
  pts: Vec3[] | null
  fork: number
  fd: Vec3
}

export interface Flame {
  x: number
  y: number
  z: number
  size: number
  r: number
  g: number
  b: number
  embers: number
  glow: number
  on: number
  seed: number
  acc: number
  layers: number
  alive: boolean
  smoke: number
  sacc?: number
}

export type TreeKind = 'charred' | 'palm' | 'pine' | 'tree' | 'willow'

export interface ClothOpts {
  nx?: number
  ny?: number
  rng: Rng
  sway?: number
  yTop: number
  len: number
  rag?: number
  x0: number
  x1: number
  z: number
  col: RGB
  col2?: RGB
}

export interface TreeOpts {
  bark?: RGB
  tip?: RGB
  tipEmis?: number
}

export interface DropOpts {
  roadMin?: number
  steep?: boolean
  maxSlope?: number
  near?: number
  far?: number
  water?: number
  at?: Pt2 | [number, number, number, number]
  ry?: number
  s?: number
  r?: Vec3
  dy?: number
  ao?: Vec3 | null
}

export interface DressCtx {
  B: Board
  rng: Rng
  drop: (
    build: (T: Soup) => void,
    r: number,
    o?: DropOpts,
  ) => Pt2 | [number, number, number, number] | null
  find: (r: number, o?: DropOpts) => Pt2 | null
  beside: (
    smin: number,
    smax: number,
    d: number,
    r: number,
  ) => [number, number, number, number] | null
  free: (x: number, z: number, r: number, roadMin?: number) => boolean
  at: (x: number, z: number, build: (T: Soup) => void, r: number, T0?: Soup | null) => void
  H: (x: number, z: number) => number
  placed: [number, number, number][]
  slope: (x: number, z: number) => number
}

export interface PropFns {
  barrel(S: Soup, x: number, y: number, z: number, s: number | undefined, rng: Rng): void
  crate(S: Soup, x: number, y: number, z: number, s: number, rng: Rng, ry?: number): void
  tree(S: Soup, rng: Rng, h: number, o?: TreeOpts): void
  stump(S: Soup, rng: Rng): void
  grave(S: Soup, rng: Rng): void
  cart(S: Soup, rng: Rng, broken: boolean): void
  bones(S: Soup, rng: Rng, n?: number): void
  skull(S: Soup, x: number, y: number, z: number, r: number, ry: number): void
  ribcage(S: Soup, rng: Rng): void
  web(S: Soup, a: Vec3, b: Vec3, c: Vec3): void
  banner(S: Soup, rng: Rng, col: RGB, h?: number): void
  fence(S: Soup, rng: Rng, len: number): void
  palisade(S: Soup, rng: Rng, len: number): void
  well(S: Soup, rng: Rng): void
  wallRun(S: Soup, rng: Rng, len: number, hMax: number): void
  towerRuin(S: Soup, rng: Rng): void
  signpost(S: Soup): void
  gibbet(S: Soup): void
  cairn(S: Soup, rng: Rng): void
  statue(S: Soup): void
  tuft(S: Soup, rng: Rng): void
  pine(S: Soup, rng: Rng, h: number): void
  willow(S: Soup, rng: Rng, h: number): void
  charred(S: Soup, rng: Rng, h: number): void
  palm(S: Soup, rng: Rng, h: number): void
  cactus(S: Soup, rng: Rng): void
  reeds(S: Soup, rng: Rng): void
  lily(S: Soup, rng: Rng): void
  shroom(S: Soup, rng: Rng): void
  log(S: Soup, rng: Rng): void
  basalt(S: Soup, rng: Rng): void
  spire(S: Soup, rng: Rng, hh: number, cols: RGB[]): void
  vent(S: Soup, rng: Rng): void
  jar(S: Soup, rng: Rng): void
  icicles(S: Soup, rng: Rng, len: number, n: number, maxH: number): void
  drift(S: Soup, r: number, col: RGB): void
  crystal(S: Soup, rng: Rng, col: RGB, emis: number): void
}

export interface SpecDef {
  hip: number
  pelvisH: number
  torsoH: number
  shX: number
  shY: number
  uArm: number
  lArm: number
  hipX: number
  uLeg: number
  lLeg: number
  stride: number
  lean: number
  stoop: number
  eyeX: number
  eyeY: number
  eyeZ: number
  top: number
}

export interface RigEntity {
  scale?: number
  flash?: number
  tint?: RGB | null
  flinch?: number
  shamble?: boolean
  shield?: PartBatch | null
  torch?: boolean
  heavy?: boolean
  claw?: boolean
  staff?: boolean
  cast?: number
  drum?: boolean
  beat?: number
  atk?: number
  bow?: boolean
  draw?: number
  pitch?: number
  weapon?: PartBatch | null
  wScale?: number
  shieldTint?: RGB | null
  helm?: boolean
  plate?: boolean
  hood?: boolean
  ahood?: boolean
  robe?: boolean
  standard?: boolean
  keg?: boolean
  wraps?: boolean
  crown?: boolean
  hop?: number
  x: number
  y: number
  z: number
  yaw: number
  mv: number
  ph: number
  lseed?: number
}

export type Kit = Record<string, PartBatch>

export interface KitSet {
  skel: Kit
  foot: Kit
  giant: Kit
  ogre: Kit
  golem: Kit
  item: Kit
  rat: Kit
  slime: Kit
  bat: Kit
  garg: Kit
  spider: Kit
  wolf: Kit
  wraith: Kit
  wisp: Kit
  toad: Kit
  arrow: PartBatch
  bolt: PartBatch
  rocket: PartBatch
  shell: PartBatch
  coin: PartBatch
  goo: PartBatch
  rubble: PartBatch
  plank: PartBatch
}

export interface DebrisOpts {
  rad?: number
  coin?: number
  bounce?: number
  flash?: number
  goo?: number
  hold?: number
}

export interface ShatterOpts {
  spread?: number
  up?: number
  life?: number
  hold?: number
}

export interface Debris {
  batch: PartBatch
  p: THREE.Vector3
  q: THREE.Quaternion
  s: THREE.Vector3
  vx: number
  vy: number
  vz: number
  w: THREE.Vector3
  ws: number
  life: number
  max: number
  tint: RGB | null
  rad: number
  rest: boolean
  coin: number
  bounce: number
  flash: number
  goo: number
  hold: number
  value?: number
}

export interface MonDef {
  name: string
  hp: number
  spd: number
  rad: number
  mass: number
  bounty: number
  lives: number
  hitH: number
  top: number
  dmg: number
  atkT: number
  eye: number[]
  scale: number
  death: string
  blade?: boolean
  tip?: string
  /** Shown from the first battlefield with jams. */
  jamTip?: string
  cat?: string
  hop?: [number, number]
  split?: [string, number]
  armor?: number
  tint?: RGB
  fly?: boolean
  alt?: [number, number]
  flap?: number
  frenzy?: number
  slip?: boolean
  explode?: { r: number; dmg: number; men: number }
  ghost?: [number, number]
  glow?: number
  aura?: [number, number]
  summon?: { type: string; n: number; every: number; max: number; hp: number }
  regen?: number
  slowRes?: number
  boss?: boolean
  stomp?: { every: number; r: number; stun: number }
  enrage?: [number, number]
}

export type Idx<T> = T & Record<string, TowerVal>

export type TowerVal = string | number | boolean | number[] | string[] | TowerDef | undefined

export interface TowerDef {
  name: string
  short: string
  icon: string
  cost: number[]
  range: number[]
  dmg: number[]
  rate: number[]
  n?: number[]
  air: boolean
  ground: boolean
  light: number[]
  desc: string[]
  minRange?: number
  splash?: number[]
  jumps?: number[]
  slow?: number[]
  slowT?: number[]
  hp?: number[]
  base?: TowerDef
  path?: string
  pierce?: number
  poison?: [number, number]
  salvo?: number
  stagger?: [number, number]
  roots?: [number, number, number]
  beam?: [number, number, number]
  hold?: number
  dodge?: number
  swift?: boolean
}

export interface TowerPath {
  key: string
  name: string
  short: string
  cost: number
  range: number
  dmg: number
  rate?: number
  n?: number
  pierce?: number
  light: number
  desc: string[]
  poison?: [number, number]
  minRange?: number
  splash?: number
  salvo?: number
  stagger?: [number, number]
  jumps?: number
  slow?: number
  slowT?: number
  roots?: [number, number, number]
  beam?: [number, number, number]
  hp?: number
  hold?: number
  dodge?: number
  swift?: boolean
}

export interface Monster extends RigEntity {
  isMan?: undefined
  swift?: undefined
  tower?: undefined
  foes?: undefined
  target?: undefined
  hold?: undefined
  dodge?: undefined
  poisonD?: number
  poisonT?: number
  poisonBy?: Tower | null
  laneT?: number
  _tx?: number
  _tz?: number
  _x0?: number
  _z0?: number
  endT?: number
  shockAt?: number
  jamTried?: boolean
  type: string
  def: MonDef
  hp: number
  maxHp: number
  s: number
  lat: number
  x: number
  y: number
  z: number
  yaw: number
  ph: number
  mv: number
  vf: number
  spdNow: number
  spdMul: number
  slowT: number
  slowF: number
  flash: number
  flinch: number
  atk: number
  cd: number
  foe: Footman | null
  prog: number
  vis: boolean
  dead: boolean
  dying: number
  ks: number
  kl: number
  hop: number
  rad: number
  mass: number
  hitH: number
  scale: number
  fly: boolean
  torch: boolean
  flame: Flame | null
  tint: RGB | null
  men: number
  struck: boolean
  step: number
  alive: boolean
  lI: number
  lx: number
  ly: number
  lz: number
  lseed: number
  vx: number
  vz: number
  pop: number
  haste: number
  hitAt: number
  beat: number
  eth: boolean
  gT: number
  cast: number
  sumN: number
  sumT: number
  stT: number
  rage: boolean
  home?: number
  lane?: number
  glowL?: boolean
  lCol?: number
  alt?: number
  side?: number
}

export interface Footman extends RigEntity {
  def?: undefined
  hitH?: undefined
  knight?: boolean
  swift?: boolean
  hold?: number
  dodge?: number
  tint?: RGB | null
  wScale?: number
  helm?: boolean
  plate?: boolean
  ahood?: boolean
  isMan: true
  tower: Tower
  slot: number
  x: number
  y: number
  z: number
  yaw: number
  ph: number
  mv: number
  atk: number
  flinch: number
  flash: number
  hp: number
  maxHp: number
  dmg: number
  rad: number
  mass: number
  s: number
  lat: number
  onRoad: boolean
  state: string
  target: Monster | null
  cd: number
  torch: boolean
  gone: boolean
  dead: boolean
  vf: number
  scale: number
  struck: boolean
  alive: boolean
  lI: number
  lx: number
  ly: number
  lz: number
  lseed: number
  flame: Flame | null
  leave: boolean
  lvlUp: boolean
  weapon: PartBatch | null
  shield: PartBatch | null
  age: number
  foes: number
}

export interface Arrow {
  x0: number
  y0: number
  z0: number
  tx: number
  ty: number
  tz: number
  t: number
  T: number
  m: Monster
  dmg: number
  tower: Tower
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  arc: number
  alive: boolean
  lI: number
  lCol: number
  lx: number
  ly: number
  lz: number
  lseed: number
  ember: number
  bolt: boolean
  pierce: number
  poison: [number, number] | null
}

export interface Shell {
  rocket?: boolean
  x0?: number
  y0?: number
  z0?: number
  tx: number
  ty: number
  tz: number
  t: number
  T?: number
  dmg: number
  splash: number
  tower: Tower
  x: number
  y: number
  z: number
  sm: number
  arc?: number
  big?: boolean
  stagger?: [number, number] | null
  vx?: number
  vy?: number
  vz?: number
  sp?: number
  m?: Monster
  wob?: number
}

export interface Stuck {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  life: number
  bolt: boolean
  green: boolean
}

export interface Field {
  x: number
  y: number
  z: number
  r: number
  dps: number
  t: number
  max: number
  tower: Tower
  arms: number[]
  zap: number
  seed: number
}

export interface Hbar {
  x: number
  y: number
  z: number
  f: number
  boss: boolean
  man: boolean
  name?: string | null
}

export interface WaveEntry {
  t: number
  type: string
  hpMul?: number
}

export type Phase = 'play' | 'clear' | 'crumble' | 'defeat' | 'rise'

export interface GameState {
  rewards: Rewards
  rewardMode: RewardMode
  /** The rewards on offer after a cleared battlefield, and the one chosen. */
  offer: RewardKey[]
  pick: RewardKey | null
  trickleN?: number
  advance?: boolean
  boardSeed?: number
  boardIndex?: number
  padCov?: null
  restart?: boolean
  B: Board
  t: number
  gold: number
  lives: number
  maxLives: number
  wave: number
  slain: number
  level: number
  run: number
  towers: Tower[]
  mons: Monster[]
  jam: JamState<Tower, Monster>
  men: Footman[]
  arrows: Arrow[]
  shells: Shell[]
  stuck: Stuck[]
  fields: Field[]
  hbars: Hbar[]
  phase: Phase
  press: number
  bountyMul: number
  dmgMul: number
  waveKills: number
  waveLeaks: number
  leaks: number
  leakTypes: Record<string, number>
  slowmo: number
  queue: WaveEntry[]
  next: WaveEntry[] | null
  waveT: number
  nextIn: number
  spawning: boolean
  bossWave: boolean
  bossAlive: boolean
  k: number
  phaseT: number
  banner: null
  started: boolean
  timeScale: number
  trickle: number
  clearT: number
  paused: boolean
  speed: number
  best: number
  seen: Record<string, number>
}

export interface Mounts {
  top: number
  door: number[]
  flame: number[] | null
  flameSize?: number
  archers?: number[][]
  ballista?: number[]
  crew?: number[]
  flameCol?: number[]
  vat?: number[]
  flame2?: number[] | null
  gun?: number[]
  gunLen?: number
  gunR?: number
  launcher?: boolean
  crystal?: number[]
  crystalS?: number
  shards?: number
  rings?: boolean
  lightAt?: number[]
  roots?: boolean
  plasma?: boolean
}

export interface TowerPiece {
  id: string
  order: number
  y: number
  soup: Soup
}

export interface Archer {
  l: number[]
  yaw: number
  draw: number
  cool: number
  e: RigEntity
  tgt?: Monster | null
  lock?: boolean
}

export type WorldMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
export type BasicMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>

export interface TowerPieceMesh {
  mesh: WorldMesh
  y: number
  t0: number
  landed: boolean
  soup: Soup
}

export interface AiOpt {
  sc: number
  cost: number
  act: string
  kind?: string
  pad?: Pad
  t?: Tower
  pi?: number
}

export interface PxGlyph {
  w: number
  bits: Uint8Array
}

export interface PxEntry {
  cv: HTMLCanvasElement
  w?: number
  o?: number
}

export interface PxRecorder {
  text?: (str: string, x: number, y: number) => void
  icon?: (name: string, x: number, y: number) => void
}

export interface PxOpts {
  shadow?: string
  outline?: string
  align?: string
  alpha?: number
}

export interface CamZoomAnim {
  to: number
  px: number
  py: number
  rate?: number
}

export interface UiRect {
  x: number
  y: number
  w: number
  h: number
  id?: string
  fn?: (() => void) | null
  hud?: boolean
  hot?: boolean
  kind?: string | null
}

export interface UiCoin {
  sx: number
  sy: number
  t: number
  T: number
  value: number
  cx: number
  cy: number
}

export interface UiMsg {
  text: string
  t: number
  dur: number
  big: boolean
}

export interface UiMenu {
  pad: Pad
  tower: Tower | null
  t: number
  focus: number
  sel: string | null
  psel: number | null
  sellArm: boolean
  pview?: number | null
  /** HUD px the wave preview added under the HUD bar when the menu was first placed. */
  extra?: number
  /** HUD px the wave preview pushed the menu down from its usual spot below the pad when it was first placed. */
  drop?: number
}

export interface UiPtr {
  x: number
  y: number
  x0: number
  y0: number
}

export interface UiGest {
  mode: string
  hud?: boolean
  btn?: UiRect | null
  pad0?: Pad | null
  late?: boolean
  d?: number
  cx?: number
  cy?: number
}

export interface UiTip {
  type: string
  /** Show the monster's jamTip. */
  jam?: boolean
  t: number
}

export interface UIState {
  ctx: CanvasRenderingContext2D | null
  s: number
  insetTop: number
  goldShown: number
  hurt: number
  coins: UiCoin[]
  msg: UiMsg | null
  hover: { pad: Pad; tower: Tower | null } | null
  menu: UiMenu | null
  armed: string | null
  idle: number
  mx: number
  my: number
  inside: boolean
  btns: UiRect[]
  hotBtn: UiRect | null
  press: string | null
  gp: { sel: number; t: number; prev: boolean[]; active: boolean }
  goldBump: number
  deny: number
  hintT: number
  titleT: number
  rangeMesh: RingMesh | null
  padMesh: RingMesh | null
  jamMesh: RingMesh | null
  soundRect: UiRect | null
  cmdRect: UiRect | null
  lbRect: UiRect | null
  plates: UiRect[]
  manual: boolean
  moved: number
  focus: number
  slainBump: number
  lastSlain: number
  touch: boolean
  ptrs: Map<number, UiPtr>
  gest: UiGest | null
  lastTap: { t: number; x: number; y: number }
  waveRect: UiRect | null
  followRect: UiRect | null
  menuRect: UiRect | null
  wake: WakeLockSentinel | null
  panning: boolean
  panEnd: number
  hud: UiRect[]
  tips: Omit<UiTip, 't'>[]
  tip: UiTip | null
  keys: Set<string>
  sndArmed: boolean
  vvT: number
  vvN: number
  hudHot: boolean
  cueMenuT: Tower | null
  cues: { idx: number }[]
}

export interface PlateOpts {
  bd?: string
  bg?: string
  hi?: string | null
}

export interface WebkitDoc extends Document {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
}

export interface WebkitEl extends HTMLElement {
  webkitRequestFullscreen?: (o?: FullscreenOptions) => Promise<void> | void
}

export interface StandaloneNav extends Navigator {
  standalone?: boolean
}

export interface RingMesh extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  seg?: number
}

export interface AuVoice {
  out: GainNode
  tail: AudioNode
  wet: GainNode | null
  last: AudioScheduledSourceNode | null
  lastT: number
}

export interface AudioState {
  ready: boolean
  muted: boolean
}

export interface NoiseBuffers {
  white: AudioBuffer
  pink: AudioBuffer
  brown: AudioBuffer
}

export interface BedNodes {
  windG: GainNode
  gustG: GainNode
  windLP: BiquadFilterNode[]
  whG: GainNode
  whF: BiquadFilterNode
  fireG: GainNode
  popBus: GainNode
  droneG: GainNode
  droneLP: BiquadFilterNode
}

export interface MixNodes {
  mute: GainNode
  sfx: GainNode
  amb: GainNode
  music: GainNode
  revIn: GainNode
}

export interface AudioGraph extends MixNodes, NoiseBuffers {
  ctx: AudioContext
  bed: BedNodes
}

export type SfxFn = (d: AudioNode, t: number, p: number) => void

export interface Chord {
  n: number[]
  m: number[]
  to: number[]
}

export interface WebkitWin extends Window {
  webkitAudioContext?: typeof AudioContext
}

export interface CwApi {
  lock?: number[]
  score: CommandScore
  [key: string]: unknown
}

declare global {
  interface Window {
    __cw: CwApi
    __load: { pct: number; label: string }
  }
}

/** Height, gap below, and drawing of each part of a screen's column. */
export interface Column {
  total: number
  parts: [number, number, (y: number) => void][]
}
