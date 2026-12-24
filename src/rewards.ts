import { makeRng } from './util'

export const REWARD_KEYS = [
  'towerCost',
  'upgradeCost',
  'damage',
  'range',
  'speed',
  'startGold',
  'startLives',
  'bounty',
] as const

export type RewardKey = (typeof REWARD_KEYS)[number]
/** How many of each reward the run has taken. */
export type Rewards = Record<RewardKey, number>
export type RewardMode = 'none' | 'ai' | 'random' | RewardKey

/** What one of each reward adds or takes off. */
export const AMOUNT: Record<RewardKey, number> = {
  towerCost: 0.1,
  upgradeCost: 0.1,
  damage: 0.05,
  range: 0.25,
  speed: 0.05,
  startGold: 80,
  startLives: 6,
  bounty: 0.12,
}

/** Multipliers, except startGold and startLives, which are added. */
export type Effects = Record<RewardKey, number>

const OFFERED = 3
// How much tougher monsters get for each reward owned.
const FOE_HEALTH = 0.04

// How much the AI commander wants each reward before it owns any.
const WEIGHT: Record<RewardKey, number> = {
  damage: 1,
  speed: 1,
  upgradeCost: 0.9,
  range: 0.8,
  bounty: 0.8,
  towerCost: 0.6,
  startGold: 0.5,
  startLives: 0.5,
}

export function newRewards(): Rewards {
  return Object.fromEntries(REWARD_KEYS.map((k) => [k, 0])) as Rewards
}

export function addReward(rewards: Rewards, key: RewardKey): Rewards {
  return { ...rewards, [key]: rewards[key] + 1 }
}

// Its own generator for each battlefield, so choosing rewards never moves the game's.
function battlefieldRng(seed: number, level: number, salt = 0) {
  return makeRng((seed * 1000 + level) ^ salt)
}

export function offerRewards(seed: number, level: number): RewardKey[] {
  const rng = battlefieldRng(seed, level),
    left: RewardKey[] = [...REWARD_KEYS]
  return Array.from({ length: OFFERED }, () => left.splice(rng.int(0, left.length - 1), 1)[0]!)
}

export function effects(r: Rewards): Effects {
  return {
    towerCost: (1 - AMOUNT.towerCost) ** r.towerCost,
    upgradeCost: (1 - AMOUNT.upgradeCost) ** r.upgradeCost,
    damage: 1 + AMOUNT.damage * r.damage,
    range: 1 + AMOUNT.range * r.range,
    speed: 1 + AMOUNT.speed * r.speed,
    startGold: AMOUNT.startGold * r.startGold,
    startLives: AMOUNT.startLives * r.startLives,
    bounty: 1 + AMOUNT.bounty * r.bounty,
  }
}

/** The health multiplier for each wave's monsters and boss. The opening monsters and boss wave reinforcements don't get it. */
export function foeHealth(r: Rewards): number {
  return 1 + FOE_HEALTH * REWARD_KEYS.reduce((sum, k) => sum + r[k], 0)
}

/** A valid URL flag wins. Without one, the AI picks for a game that shows screens. */
export function rewardMode(flag: string | undefined, screens: boolean): RewardMode {
  const valid: readonly string[] = ['none', 'ai', 'random', ...REWARD_KEYS]
  if (flag !== undefined && valid.includes(flag)) return flag as RewardMode
  return screens ? 'ai' : 'none'
}

export function aiPick(offer: RewardKey[], owned: Rewards): RewardKey {
  const want = (k: RewardKey) => WEIGHT[k] / (1 + 0.25 * owned[k])
  return offer.reduce((best, k) => (want(k) > want(best) ? k : best))
}

/** The reward taken when nobody chose one. A named mode takes it whether offered or not. */
export function autoPick(
  mode: RewardMode,
  offer: RewardKey[],
  owned: Rewards,
  seed: number,
  level: number,
): RewardKey | null {
  if (mode === 'none') return null
  if (mode !== 'ai' && mode !== 'random') return mode
  if (!offer.length) return null
  return mode === 'ai' ? aiPick(offer, owned) : battlefieldRng(seed, level, 0x5a5a5a5a).pick(offer)
}
