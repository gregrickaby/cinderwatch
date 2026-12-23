import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Board, WaveEntry } from './types'

async function load() {
  vi.resetModules()
  const waves = await import('./waves')
  const { G } = await import('./towers')
  const { BIOMES } = await import('./biome')
  const { MON } = await import('./monsters')
  const { rnd } = await import('./util')
  G.B = { bio: BIOMES[0] } as unknown as Board
  G.level = 0
  G.k = 0
  G.phase = 'play'
  G.press = 1
  G.waveLeaks = 0
  G.lives = 20
  G.gold = 0
  return { ...waves, G, BIOMES, MON, rnd }
}

type Ctx = Awaited<ReturnType<typeof load>>
let c: Ctx

beforeEach(async () => {
  c = await load()
})

const tally = (q: WaveEntry[]) => {
  const out: Record<string, number> = {}
  for (const e of q) out[e.type] = (out[e.type] ?? 0) + 1
  return out
}

const expectPreviewOf = (q: WaveEntry[]) => {
  const preview = c.wavePreview(q)
  const want = tally(q)
  expect(preview.map((p) => p.type).sort()).toEqual(Object.keys(want).sort())
  for (const p of preview) {
    expect(p.count).toBe(want[p.type])
    expect(p.boss).toBe(c.BIOMES.some((b) => b.boss.includes(p.type)))
  }
  expect(preview.reduce((a, p) => a + p.count, 0)).toBe(q.length)
  const ordered = [...preview].sort((a, b) => Number(b.boss) - Number(a.boss) || b.count - a.count)
  expect(preview.map((p) => [p.boss, p.count])).toEqual(ordered.map((p) => [p.boss, p.count]))
}

describe('wave preview', () => {
  it('preview counts equal the number of each monster type in the queue', () => {
    const known = ['rat', 'skel', 'bat', 'rat', 'giant', 'skel', 'rat'].map((type, t) => ({
      t,
      type,
    }))
    known.push({ t: 7, type: 'rat' }, { t: 8, type: 'skel' })
    expect(c.wavePreview(known)).toEqual([
      { type: 'giant', count: 1, boss: true },
      { type: 'rat', count: 4, boss: false },
      { type: 'skel', count: 3, boss: false },
      { type: 'bat', count: 1, boss: false },
    ])
    for (const level of [0, 4, 9]) {
      c.G.level = level
      for (let k = 1; k <= 7; k++) expectPreviewOf(c.buildWave(k, level))
    }
  })

  it('the queue shown in the gap is the queue the next wave spawns', () => {
    for (let k = 1; k <= 6; k++) {
      c.G.k = k
      c.queueNextWave()
      const stored = c.G.next
      if (!stored) throw new Error('G.next is empty after queueNextWave()')
      const copy = structuredClone(stored)
      const shown = c.wavePreview(stored)
      const bosses = k + 1 === c.WPL ? [c.bossType()] : []
      expect(shown.filter((p) => p.boss).map((p) => p.type)).toEqual(bosses)
      expect(shown[0]?.boss).toBe(k + 1 === c.WPL)
      for (let i = 0; i < 5; i++) c.rnd()
      c.G.k++
      const spawned = c.takeWave()
      expect(spawned).toEqual(copy)
      expect(c.wavePreview(spawned)).toEqual(shown)
      expect(c.G.next).toBeNull()
    }
  })

  it('every monster a wave can spawn has an icon', async () => {
    const { MONSTER_ICONS } = await import('./monster-icons')
    const types = new Set([
      ...Object.keys(c.ROSTER),
      ...c.BIOMES.flatMap((b) => b.boss),
      ...Object.keys(c.MON),
    ])
    const got = [...types].map((type) => [type, MONSTER_ICONS[type]?.map((row) => row.length)])
    expect(got).toEqual([...types].map((type) => [type, Array(13).fill(13)]))
  })
})
