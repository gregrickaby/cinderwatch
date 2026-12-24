import { describe, expect, it } from 'vitest'
import {
  JAM,
  monsterGone,
  newJam,
  pickTarget,
  tickJam,
  type JamMonster,
  type JamTower,
} from './jam'

function tower(kind: string, x: number, z: number, state = 'active'): JamTower {
  return { kind, x, z, alive: true, state }
}

function mon(type: string, x: number, z: number): JamMonster {
  return { type, x, z }
}

describe('tower jams', () => {
  it('monsters pick a target from battlefield 3 on', () => {
    for (const type of ['bomber', 'gargoyle'] as const) {
      const near = tower('archer', JAM.reach[type] * 0.5, 0)
      for (const level of [0, 1]) {
        expect(pickTarget(newJam(), mon(type, 0, 0), [near], level)).toBeNull()
      }
      expect(pickTarget(newJam(), mon(type, 0, 0), [near], 2)).toBe(near)
    }
  })

  it('the nearest tower that can be jammed is picked', () => {
    const reach = JAM.reach.bomber
    const guard = tower('guard', reach * 0.1, 0)
    const building = tower('archer', 0, reach * 0.2, 'build')
    const upgrading = tower('bombard', -reach * 0.3, 0, 'upgrade')
    const nearest = tower('spire', 0, -reach * 0.5)
    const farther = tower('archer', reach * 0.8, 0)
    const towers = [farther, guard, building, upgrading, nearest]
    expect(pickTarget(newJam(), mon('bomber', 0, 0), towers, 2)).toBe(nearest)
  })

  it('only one tower is targeted or jammed at a time', () => {
    const reach = JAM.reach.bomber
    const towers = [tower('archer', reach * 0.3, 0), tower('bombard', reach * 0.6, 0)]
    const jam = newJam()
    expect(pickTarget(jam, mon('bomber', 0, 0), towers, 2)).toBe(towers[0])
    expect(pickTarget(jam, mon('bomber', 0, 0), towers, 2)).toBeNull()
    expect(tickJam(jam, JAM.warn)).toBe(towers[0])
    expect(jam.jammed).toBe(towers[0])
    expect(pickTarget(jam, mon('bomber', 0, 0), towers, 2)).toBeNull()
  })

  it('the last tower jammed is skipped', () => {
    const reach = JAM.reach.bomber
    const first = tower('archer', reach * 0.3, 0)
    const second = tower('bombard', reach * 0.6, 0)
    const jam = newJam()
    expect(pickTarget(jam, mon('bomber', 0, 0), [first], 2)).toBe(first)
    expect(tickJam(jam, JAM.warn)).toBe(first)
    tickJam(jam, JAM.time)
    expect(jam.jammed).toBeNull()
    expect(pickTarget(jam, mon('bomber', 0, 0), [first], 2)).toBeNull()
    expect(pickTarget(jam, mon('bomber', 0, 0), [first, second], 2)).toBe(second)
  })

  it('a monster that dies during the warning jams nothing', () => {
    const near = tower('archer', JAM.reach.bomber * 0.5, 0)
    const jam = newJam()
    const m = mon('bomber', 0, 0)
    expect(pickTarget(jam, m, [near], 2)).toBe(near)
    tickJam(jam, JAM.warn / 2)
    monsterGone(jam, m)
    expect(tickJam(jam, JAM.warn)).toBeNull()
    expect(jam.jammed).toBeNull()
    expect(pickTarget(jam, mon('bomber', 0, 0), [near], 2)).toBe(near)
  })
})
