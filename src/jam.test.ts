import { describe, expect, it } from 'vitest'
import {
  isJammer,
  JAM,
  monsterGone,
  newJam,
  pickTarget,
  resetJam,
  tickJam,
  towerGone,
  type JamMonster,
  type JamTower,
} from './jam'

const archer = (x = 1, z = 0): JamTower => ({ kind: 'archer', x, z, alive: true, state: 'active' })

const mon = (type = 'bomber'): JamMonster => ({ type, x: 0, z: 0 })

/** A state with nothing warned or jammed, whatever it has counted. */
const cleared = (jam: ReturnType<typeof newJam>) => ({ ...newJam(), tally: jam.tally })

/** A jam landed on `t`. */
function jammedOn(t: JamTower) {
  const jam = newJam()
  pickTarget(jam, mon(), [t], JAM.level)
  tickJam(jam, JAM.warn)
  return jam
}

describe('isJammer', () => {
  it('is true only for sappers and gargoyles', () => {
    expect(isJammer('bomber')).toBe(true)
    expect(isJammer('gargoyle')).toBe(true)
    expect(isJammer('goblin')).toBe(false)
  })
})

describe('pickTarget', () => {
  it('no monster picks a target on battlefield 2', () => {
    for (const type of ['bomber', 'gargoyle'])
      expect(pickTarget(newJam(), mon(type), [archer()], 1)).toBeNull()
  })

  it('finds nothing with no towers, and the monster keeps its try', () => {
    const jam = newJam(),
      m = mon(),
      t = archer()
    expect(pickTarget(jam, m, [], JAM.level)).toBeNull()
    expect(m.jamTried).toBeUndefined()
    expect(pickTarget(jam, m, [t], JAM.level)).toBe(t)
    expect(jam).toMatchObject({ target: t, source: m, warn: JAM.warn })
    expect(m.jamTried).toBe(true)
  })

  it('a monster picks only once', () => {
    const jam = newJam(),
      m = mon()
    pickTarget(jam, m, [archer()], JAM.level)
    resetJam(jam)
    expect(pickTarget(jam, m, [archer()], JAM.level)).toBeNull()
  })

  it('a monster that is not a jammer never picks', () => {
    expect(pickTarget(newJam(), mon('goblin'), [archer()], JAM.level)).toBeNull()
  })

  it('skips a tower out of reach or dead', () => {
    const far = archer(JAM.reach.bomber + 0.01)
    const dead = { ...archer(), alive: false }
    expect(pickTarget(newJam(), mon(), [far, dead], JAM.level)).toBeNull()
  })

  it('reaches farther for a gargoyle, along both axes', () => {
    const t = archer(0, JAM.reach.gargoyle)
    expect(pickTarget(newJam(), mon(), [t], JAM.level)).toBeNull()
    expect(pickTarget(newJam(), mon('gargoyle'), [t], JAM.level)).toBe(t)
  })
})

describe('the warning', () => {
  it('a tower sold during the warning jams nothing', () => {
    const t = archer(),
      jam = newJam()
    pickTarget(jam, mon(), [t], JAM.level)
    t.alive = false
    expect(tickJam(jam, JAM.warn)).toBeNull()
    expect(jam).toEqual(cleared(jam))
  })

  it('towerGone cancels a warning on that tower only', () => {
    const t = archer(),
      jam = newJam()
    pickTarget(jam, mon(), [t], JAM.level)
    towerGone(jam, archer())
    expect(jam.target).toBe(t)
    towerGone(jam, t)
    expect(jam).toEqual(cleared(jam))
  })

  it('a tower upgraded during the warning jams nothing and frees the limit', () => {
    const t = archer(),
      jam = newJam()
    pickTarget(jam, mon(), [t], JAM.level)
    t.state = 'upgrade'
    expect(tickJam(jam, JAM.warn)).toBeNull()
    expect(jam).toEqual(cleared(jam))
    const other = archer()
    expect(pickTarget(jam, mon(), [t, other], JAM.level)).toBe(other)
  })

  it('monsterGone from a monster that is not the source does nothing', () => {
    const t = archer(),
      jam = newJam()
    pickTarget(jam, mon(), [t], JAM.level)
    monsterGone(jam, mon())
    expect(jam.target).toBe(t)
    expect(tickJam(jam, JAM.warn)).toBe(t)
  })
})

describe('the jam', () => {
  it('ends after JAM.time in small steps', () => {
    const t = archer(),
      jam = jammedOn(t)
    const dt = 1 / 64
    for (let i = 1; i < JAM.time / dt; i++) tickJam(jam, dt)
    expect(jam.jammed).toBe(t)
    tickJam(jam, dt)
    expect(jam).toMatchObject({ jammed: null, time: 0, last: t })
  })

  it('keeps running when the tower starts an upgrade', () => {
    const t = archer(),
      jam = jammedOn(t)
    t.state = 'upgrade'
    tickJam(jam, JAM.time / 2)
    expect(jam.jammed).toBe(t)
    expect(jam.time).toBe(JAM.time / 2)
  })

  it('towerGone on the jammed tower frees the limit', () => {
    const t = archer(),
      jam = jammedOn(t)
    towerGone(jam, archer())
    expect(jam.jammed).toBe(t)
    towerGone(jam, t)
    expect(jam).toMatchObject({ jammed: null, time: 0 })
    const other = archer()
    expect(pickTarget(jam, mon(), [other], JAM.level)).toBe(other)
  })

  it('a second pick after the jam ends avoids the last tower', () => {
    const first = archer(1),
      second = archer(2),
      jam = jammedOn(first)
    tickJam(jam, JAM.time)
    expect(pickTarget(jam, mon(), [first, second], JAM.level)).toBe(second)
  })

  it('resetJam clears everything, the last tower too', () => {
    const t = archer(),
      jam = jammedOn(t)
    resetJam(jam)
    expect(jam).toEqual(cleared(jam))
    expect(pickTarget(jam, mon(), [t], JAM.level)).toBe(t)
  })
})

describe('the tally', () => {
  const none = { warnings: 0, jams: 0 }

  it('counts warnings started and jams landed by the monster type', () => {
    const jam = newJam()
    expect(jam.tally).toEqual({ bomber: none, gargoyle: none })
    pickTarget(jam, mon(), [archer()], JAM.level)
    pickTarget(jam, mon(), [archer()], JAM.level)
    tickJam(jam, JAM.warn)
    tickJam(jam, JAM.time)
    const source = mon('gargoyle')
    pickTarget(jam, source, [archer()], JAM.level)
    monsterGone(jam, source)
    expect(jam.tally).toEqual({
      bomber: { warnings: 1, jams: 1 },
      gargoyle: { warnings: 1, jams: 0 },
    })
  })

  it('outlasts resetJam, and starts at 0 in a new state', () => {
    const jam = jammedOn(archer())
    resetJam(jam)
    expect(jam.tally.bomber).toEqual({ warnings: 1, jams: 1 })
    expect(newJam().tally.bomber).toEqual(none)
  })
})
