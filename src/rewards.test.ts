import { describe, expect, it } from 'vitest'
import {
  addReward,
  aiPick,
  autoPick,
  effects,
  foeHealth,
  newRewards,
  offerRewards,
  REWARD_KEYS,
  rewardMode,
  type Rewards,
} from './rewards'

const owning = (over: Partial<Rewards>): Rewards => ({ ...newRewards(), ...over })

describe('effects', () => {
  it('a reward picked 50 times leaves the costs above 0', () => {
    for (const key of REWARD_KEYS) {
      let r = newRewards()
      for (let i = 0; i < 50; i++) r = addReward(r, key)
      expect(effects(r).towerCost).toBeGreaterThan(0)
      expect(effects(r).upgradeCost).toBeGreaterThan(0)
    }
  })
})

describe('foeHealth', () => {
  it('is exactly 1 with no rewards', () => {
    expect(foeHealth(newRewards())).toBe(1)
  })

  it('grows by the same step for each reward owned, whichever it is', () => {
    const step = foeHealth(owning({ damage: 1 })) - 1
    expect(step).toBeGreaterThan(0)
    for (const key of REWARD_KEYS) expect(foeHealth(owning({ [key]: 1 }))).toBeCloseTo(1 + step)
    expect(foeHealth(owning({ damage: 2, range: 1, bounty: 3 }))).toBeCloseTo(1 + 6 * step)
  })
})

describe('rewardMode', () => {
  it('takes a valid flag, with or without screens', () => {
    for (const flag of ['none', 'ai', 'random', ...REWARD_KEYS]) {
      expect(rewardMode(flag, true)).toBe(flag)
      expect(rewardMode(flag, false)).toBe(flag)
    }
  })

  it('else is ai with screens and none without', () => {
    for (const flag of [undefined, '', '1', 'Damage']) {
      expect(rewardMode(flag, true)).toBe('ai')
      expect(rewardMode(flag, false)).toBe('none')
    }
  })
})

describe('aiPick', () => {
  it('takes the reward it wants most, and the first of a tie', () => {
    expect(aiPick(['startGold', 'range', 'upgradeCost'], newRewards())).toBe('upgradeCost')
    expect(aiPick(['speed', 'damage', 'range'], newRewards())).toBe('speed')
    expect(aiPick(['damage', 'speed', 'range'], newRewards())).toBe('damage')
  })

  it('wants a reward less the more of it is owned', () => {
    expect(aiPick(['damage', 'range', 'startGold'], owning({ damage: 2 }))).toBe('range')
  })
})

describe('autoPick', () => {
  const offer = offerRewards(7, 2)

  it('none takes nothing', () => {
    expect(autoPick('none', offer, newRewards(), 7, 2)).toBeNull()
  })

  it('ai takes what aiPick takes', () => {
    expect(autoPick('ai', offer, newRewards(), 7, 2)).toBe(aiPick(offer, newRewards()))
  })

  it('random takes one of the offer, the same for the same battlefield', () => {
    const seen = new Set<number>()
    for (let seed = 1; seed <= 60; seed++) {
      const three = offerRewards(seed, 1),
        got = autoPick('random', three, newRewards(), seed, 1)!
      expect(autoPick('random', three, newRewards(), seed, 1)).toBe(got)
      seen.add(three.indexOf(got))
    }
    expect([...seen].sort()).toEqual([0, 1, 2])
  })

  it('a named mode takes that reward, offered or not', () => {
    for (const key of REWARD_KEYS) expect(autoPick(key, offer, newRewards(), 7, 2)).toBe(key)
  })

  it('takes nothing from an empty offer', () => {
    expect(autoPick('ai', [], newRewards(), 7, 2)).toBeNull()
    expect(autoPick('random', [], newRewards(), 7, 2)).toBeNull()
  })
})
