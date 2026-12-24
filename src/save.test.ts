import { describe, expect, it, vi } from 'vitest'
import {
  clearSave,
  continueRun,
  readSave,
  SAVE_KEY,
  SAVE_VERSION,
  saveRun,
  savingOn,
  type RunSave,
  type SaveStore,
} from './save'
import { newRewards } from './rewards'
import { WPL } from './waves'

const run: RunSave = {
  level: 2,
  boardSeed: 4821,
  boardIndex: 3,
  biomeStart: 1,
  press: 1.35,
  run: 5,
  cleared: 14,
}

function memoryStore(broken: Partial<SaveStore> = {}): SaveStore {
  const items = new Map<string, string>()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    ...broken,
  }
}

const fail = () => {
  throw new Error('blocked')
}

function holding(fields: Record<string, unknown>) {
  const store = memoryStore()
  store.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, ...run, used: false, ...fields }))
  return store
}

describe('field bounds', () => {
  it.each<[string, unknown]>([
    ['level', 1000],
    ['boardSeed', 0],
    ['boardSeed', 1.5],
    ['boardSeed', 1e7],
    ['boardIndex', -1],
    ['boardIndex', 0.5],
    ['boardIndex', 1e7],
    ['biomeStart', 5],
    ['biomeStart', 0.5],
    ['biomeStart', -1e7],
    ['press', -1],
    ['press', 3.5],
    ['press', null],
    ['run', 0],
    ['run', 2.5],
    ['run', 1e7],
    ['cleared', 1.5],
    ['cleared', 7000],
    ['used', 0],
    ['used', undefined],
  ])('%s = %s gives no save', (field, value) => {
    const store = holding({ [field]: value })
    expect(readSave(store)).toBeNull()
    expect(store.getItem(SAVE_KEY)).toBeNull()
  })

  it('a number too large for JSON gives no save', () => {
    const store = memoryStore()
    const text = holding({}).getItem(SAVE_KEY)!.replace('1.35', '1e999')
    store.setItem(SAVE_KEY, text)
    expect(readSave(store)).toBeNull()
  })

  it('takes the values at the limits', () => {
    const edge = { level: 999, boardIndex: 0, press: 2.5000000000000004, cleared: 0, run: 1 }
    expect(readSave(holding(edge))).toMatchObject(edge)
  })

  it('takes no more cleared waves than seven a battlefield', () => {
    expect(readSave(holding({ cleared: WPL * run.level }))).toMatchObject({ cleared: 14 })
    expect(readSave(holding({ cleared: WPL * run.level + 1 }))).toBeNull()
  })

  it('returns only the run fields', () => {
    expect(readSave(holding({ extra: 1 }))).toEqual(run)
  })
})

describe('rewards', () => {
  it('a run saved without any loads without them', () => {
    const found = readSave(holding({}))
    expect(found).toEqual(run)
    expect(found).not.toHaveProperty('rewards')
  })

  it('keeps the counts, from 0 to 999', () => {
    const rewards = { ...newRewards(), damage: 999, range: 1 }
    expect(readSave(holding({ rewards }))).toEqual({ ...run, rewards })
  })

  it.each<[string, unknown]>([
    ['null', null],
    ['a number', 3],
    ['a missing count', { ...newRewards(), bounty: undefined }],
    ['a negative count', { ...newRewards(), speed: -1 }],
    ['a part count', { ...newRewards(), speed: 1.5 }],
    ['a count over 999', { ...newRewards(), speed: 1000 }],
    ['a string count', { ...newRewards(), speed: '1' }],
  ])('%s gives no save', (_name, rewards) => {
    const store = holding({ rewards })
    expect(readSave(store)).toBeNull()
    expect(store.getItem(SAVE_KEY)).toBeNull()
  })
})

describe('a used save', () => {
  it.each<Partial<RunSave>>([
    { level: 3 },
    { boardSeed: 4822 },
    { boardIndex: 4 },
    { biomeStart: 2 },
    { run: 6 },
  ])('is replaced by another battlefield (%o)', (change) => {
    const store = holding({ used: true })
    saveRun(store, { ...run, ...change })
    expect(readSave(store)).toEqual({ ...run, ...change })
  })

  it('a damaged save is replaced', () => {
    const store = memoryStore()
    store.setItem(SAVE_KEY, '{')
    saveRun(store, run)
    expect(readSave(store)).toEqual(run)
  })
})

describe('storage that throws', () => {
  it('on get: nothing is read, written or thrown', () => {
    const setItem = vi.fn<SaveStore['setItem']>()
    const store = memoryStore({ getItem: fail, setItem })
    expect(() => saveRun(store, run)).not.toThrow()
    expect(setItem).not.toHaveBeenCalled()
    expect(readSave(store)).toBeNull()
    expect(continueRun(store)).toBeNull()
  })

  it('on set: saving does nothing, and Continue is refused', () => {
    expect(() => saveRun(memoryStore({ setItem: fail }), run)).not.toThrow()
    const text = holding({}).getItem(SAVE_KEY)
    const store = memoryStore({ getItem: () => text, setItem: fail })
    expect(continueRun(store)).toBeNull()
  })

  it('on remove: a bad save still gives null', () => {
    const store = memoryStore({ getItem: () => '{', removeItem: fail })
    expect(readSave(store)).toBeNull()
    expect(() => clearSave(store)).not.toThrow()
  })
})

describe('savingOn', () => {
  it('is on for the plain game and a challenge link', () => {
    expect(savingOn(true, {})).toBe(true)
    expect(savingOn(true, { vs: 'ABC-12' })).toBe(true)
  })

  it('is off without screens', () => {
    expect(savingOn(false, {})).toBe(false)
  })

  it.each(['seed', 'level', 'board', 'biome', 'k', 'rewards'])('is off with #%s', (flag) => {
    expect(savingOn(true, { [flag]: '1' })).toBe(false)
  })
})
