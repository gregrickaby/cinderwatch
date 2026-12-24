import { describe, expect, it } from 'vitest'
import {
  addReward,
  AMOUNT,
  effects,
  newRewards,
  offerRewards,
  REWARD_KEYS,
  type Effects,
  type RewardKey,
  type Rewards,
} from './rewards'
import { continueRun, saveRun, type RunSave, type SaveStore } from './save'

function memoryStore(): SaveStore {
  const items = new Map<string, string>()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
}

const keys: RewardKey[] = [
  'towerCost',
  'upgradeCost',
  'damage',
  'range',
  'speed',
  'startGold',
  'startLives',
  'bounty',
]

const none: Effects = {
  towerCost: 1,
  upgradeCost: 1,
  damage: 1,
  range: 1,
  speed: 1,
  startGold: 0,
  startLives: 0,
  bounty: 1,
}

const twice: Record<RewardKey, () => number> = {
  towerCost: () => (1 - AMOUNT.towerCost) ** 2,
  upgradeCost: () => (1 - AMOUNT.upgradeCost) ** 2,
  damage: () => 1 + AMOUNT.damage * 2,
  range: () => 1 + AMOUNT.range * 2,
  speed: () => 1 + AMOUNT.speed * 2,
  startGold: () => AMOUNT.startGold * 2,
  startLives: () => AMOUNT.startLives * 2,
  bounty: () => 1 + AMOUNT.bounty * 2,
}

describe('rewards', () => {
  it('an offer always has three different rewards', () => {
    const seen = new Set<RewardKey>()
    for (let seed = 1; seed <= 200; seed++) {
      for (let level = 0; level <= 9; level++) {
        const offer = offerRewards(seed, level)
        expect(offer).toHaveLength(3)
        expect(new Set(offer).size).toBe(3)
        expect(offerRewards(seed, level)).toEqual(offer)
        for (const key of offer) {
          expect(REWARD_KEYS).toContain(key)
          seen.add(key)
        }
      }
    }
    expect(seen.size).toBe(keys.length)
  })

  it('each reward changes only the value it names, and two of the same add up as described', () => {
    const base = effects(newRewards())
    for (const key of keys) {
      const one = addReward(newRewards(), key)
      const first = effects(one)
      expect(keys.filter((k) => first[k] !== base[k])).toEqual([key])
      expect(effects(addReward(one, key))[key]).toBeCloseTo(twice[key]())
    }
  })

  it('a new run has no rewards', () => {
    const rewards = newRewards()
    expect([...REWARD_KEYS].sort()).toEqual([...keys].sort())
    expect(rewards).toEqual(Object.fromEntries(keys.map((k) => [k, 0])))
    expect(effects(rewards)).toEqual(none)
    const added = addReward(rewards, 'damage')
    expect(added).not.toBe(rewards)
    expect(added.damage).toBe(1)
    expect(rewards).toEqual(newRewards())
  })

  it('a continued run keeps its rewards', () => {
    const rewards: Rewards = { ...newRewards(), towerCost: 2, startLives: 1, bounty: 3 }
    const run: RunSave = {
      level: 2,
      boardSeed: 4821,
      boardIndex: 3,
      biomeStart: -2,
      press: 1.35,
      run: 5,
      cleared: 14,
      rewards,
    }
    const store = memoryStore()
    saveRun(store, run)
    expect(continueRun(store)?.rewards).toEqual(rewards)
  })
})
