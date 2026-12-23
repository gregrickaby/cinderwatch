import { describe, expect, it } from 'vitest'
import {
  clearSave,
  continueRun,
  readSave,
  SAVE_KEY,
  SAVE_VERSION,
  saveRun,
  type RunSave,
  type SaveStore,
} from './save'

function memoryStore(): SaveStore {
  const items = new Map<string, string>()
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }
}

const run: RunSave = {
  level: 2,
  boardSeed: 4821,
  boardIndex: 3,
  biomeStart: -2,
  press: 1.35,
  run: 5,
  cleared: 14,
}

/** A good save with one field changed; `undefined` drops the field. */
function changed(field: string, value: unknown) {
  const store = memoryStore()
  saveRun(store, run)
  const data = JSON.parse(store.getItem(SAVE_KEY)!)
  return JSON.stringify({ ...data, [field]: value })
}

const bad: [string, () => string][] = [
  ['text that is not JSON', () => '{level'],
  ['JSON null', () => 'null'],
  ['an array', () => '[]'],
  ['a missing field', () => changed('boardSeed', undefined)],
  ['a string in a number field', () => changed('level', '2')],
  ['level 0', () => changed('level', 0)],
  ['level 1.5', () => changed('level', 1.5)],
  ['press 0', () => changed('press', 0)],
  ['a negative cleared count', () => changed('cleared', -1)],
  ['an unknown version', () => changed('v', SAVE_VERSION + 1)],
]

describe('saved run', () => {
  it('a save read back gives the same values', () => {
    const store = memoryStore()
    saveRun(store, run)
    expect(readSave(store)).toMatchObject(run)
  })

  it.each(bad)('%s gives no save and is deleted', (_name, text) => {
    const store = memoryStore()
    store.setItem(SAVE_KEY, text())
    expect(readSave(store)).toBeNull()
    expect(store.getItem(SAVE_KEY)).toBeNull()
  })

  it('after one Continue, a reload on the same battlefield offers no Continue', () => {
    const store = memoryStore()
    saveRun(store, run)
    expect(continueRun(store)).toMatchObject(run)
    expect(readSave(store)).toBeNull()
    saveRun(store, { ...run, press: 1.1 })
    expect(readSave(store)).toBeNull()
    expect(continueRun(store)).toBeNull()
  })

  it('after the next battlefield starts, Continue is offered again', () => {
    const store = memoryStore()
    saveRun(store, run)
    continueRun(store)
    saveRun(store, run)
    const next = { ...run, level: 3, boardIndex: 4, cleared: 21 }
    saveRun(store, next)
    expect(readSave(store)).toMatchObject(next)
    expect(continueRun(store)).toMatchObject(next)
  })

  it('defeat removes the save', () => {
    const store = memoryStore()
    saveRun(store, run)
    clearSave(store)
    expect(store.getItem(SAVE_KEY)).toBeNull()
    expect(readSave(store)).toBeNull()
  })
})
