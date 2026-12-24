import { clamp, rnd, rr } from './util'
import { BIOMES } from './biome'
import { G } from './towers'
import { MON } from './monsters'
import { foeHealth } from './rewards'
import type { WaveEntry } from './types'
import { TOTALS, addGold } from './screens'

export const WPL = 7
export function waveLabel() {
  return 'Wave ' + (G.phase === 'rise' ? 1 : Math.max(1, G.k)) + '/' + WPL
}
export function progressLabel() {
  return 'Battlefield ' + (G.level + 1) + ' · ' + waveLabel()
}
export const ROSTER: Record<string, number[]> = {
  skel: [4, 3, 6, 0.5, 1, 5],
  rat: [1.7, 5, 9, 0.2, 2, 3],
  bat: [4.2, 3, 5, 0.35, 2, 1.3],
  ghoul: [5.5, 2, 4, 0.4, 2, 2],
  slime: [9.5, 1, 3, 0.9, 3, 2],
  spider: [3, 3, 6, 0.25, 3, 2],
  scarab: [1.9, 5, 8, 0.18, 2, 0],
  knight: [12.5, 1, 3, 0.5, 4, 2],
  wolf: [5.5, 2, 4, 0.35, 4, 1.6],
  bomber: [6, 1, 2, 0.8, 4, 1.2],
  wraith: [9, 1, 3, 0.7, 5, 1.4],
  toad: [8, 1, 3, 0.7, 5, 0.7],
  wisp: [2.6, 4, 7, 0.22, 5, 0.8],
  drummer: [13, 1, 1, 1, 6, 0.9],
  gargoyle: [11, 1, 3, 0.6, 6, 0.9],
  necro: [18, 1, 1, 1.2, 7, 0.9],
  mummy: [15, 1, 2, 0.9, 7, 0.9],
  brute: [32, 1, 1, 2, 8, 0.7],
  golem: [40, 1, 1, 2, 8, 0.7],
  brood: [30, 1, 1, 2, 9, 0.6],
}
export function waveMenu(k: number, level: number) {
  const w = level * 5 + (k >= WPL ? 5 : Math.min(k, 4)),
    bio = G.B.bio,
    menu: [string, number][] = []
  for (const ty in ROSTER) {
    const r = ROSTER[ty],
      mul = bio.mobs[ty] === undefined ? 1 : bio.mobs[ty],
      un = Math.min(r![4]!, bio.early[ty] || 99),
      wt = r![5] ? r![5] * mul : bio.mobs[ty] || 0
    if (w >= un && wt > 0) menu.push([ty, wt * (w === un && w > 1 ? 2.2 : 1)])
  }
  return menu
}
export function bossType() {
  const b = G.B.bio.boss
  return b[Math.floor(G.level / BIOMES.length) % b.length]!
}
export function buildWave(k: number, level: number) {
  const q: WaveEntry[] = [],
    boss = k === WPL,
    kb = boss ? 5 : k,
    lv = 1 + 0.25 * level
  let budget = (34 + 25 * (kb - 1)) * lv * G.press * (boss ? 0.7 : 1),
    heavy = 0,
    air = budget * 0.42
  const tough = foeHealth(G.rewards)
  const hpMul =
    tough *
    (1 + (0.13 + 0.025 * clamp(level - 3, 0, 8)) * (kb - 1)) *
    (1 + 0.27 * level + 0.03 * Math.max(0, level - 8) ** 2) *
    (0.85 + 0.15 * G.press)
  const menu = waveMenu(k, level),
    tot = menu.reduce((a, b) => a + b[1], 0)
  let t = 0.6
  if (boss)
    q.push({
      t: 2.2,
      type: bossType()!,
      hpMul:
        (1 + 0.4 * level + 0.05 * clamp(level - 4, 0, 5) ** 2) *
        (1 +
          0.9 * clamp(1 - level / 8, 0, 1) +
          1.2 * clamp(level, 0, 1) * clamp(1.15 - 0.25 * level, 0, 1)) *
        Math.pow(G.press, 0.4) *
        tough,
    })
  while (budget > 0) {
    let r = rnd() * tot,
      type = 'skel'
    for (const [ty, w] of menu) {
      r -= w
      if (r <= 0) {
        type = ty
        break
      }
    }
    let R = ROSTER[type]
    if (
      R![0]! > budget + 5 ||
      (R![0]! >= 30 && heavy >= 1 + (level >> 1)) ||
      (MON[type]!.fly && air <= 0)
    ) {
      type = 'skel'
      R = ROSTER.skel
    }
    if (R![0]! >= 30) heavy++
    const n = Math.floor(rr(R![1]!, R![2]! + 0.999)),
      gap = R![3]
    for (let i = 0; i < n && budget > 0; i++) {
      q.push({ t, type, hpMul })
      t += gap! * rr(0.8, 1.25)
      budget -= R![0]!
      if (MON[type]!.fly) air -= R![0]!
    }
    t += rr(1.1, 2.3) * (boss ? 1.5 : 1)
  }
  q.sort((a, b) => a.t - b.t)
  return q
}
export function wavePreview(queue: WaveEntry[]) {
  const counts = new Map<string, number>()
  for (const e of queue) counts.set(e.type, (counts.get(e.type) ?? 0) + 1)
  return Array.from(counts, ([type, count]) => ({ type, count, boss: !!MON[type]!.boss })).sort(
    (a, b) => Number(b.boss) - Number(a.boss) || b.count - a.count,
  )
}
/** Sizes in HUD px of the preview plate's cells, and which of them fit in maxW. */
export function fitPreview(
  groups: ReturnType<typeof wavePreview>,
  measure: (str: string) => number,
  maxW: number,
) {
  const all = groups.map((g) => {
    const label = g.boss ? 'BOSS' : '×' + g.count,
      textX = (g.boss ? 17 : 13) + 2
    return { ...g, label, textX, w: textX + measure(label) }
  })
  for (let n = all.length; ; n--) {
    const cells = all.slice(0, n),
      more = n < all.length ? '+' + (all.length - n) : '',
      // 6 between cells, 5 of padding on each side
      w = cells.reduce((a, q) => a + q.w + 6, more ? measure(more) + 6 : 0) - 6 + 10
    if (w <= maxW || n <= 1) return { cells, more, w }
  }
}
let lastFit: { queue: WaveEntry[]; maxW: number; fit: ReturnType<typeof fitPreview> } | undefined
/** The preview cells for a queue, worked out again only when the queue array or maxW changes. */
export function previewFit(queue: WaveEntry[], measure: (str: string) => number, maxW: number) {
  if (lastFit?.queue !== queue || lastFit.maxW !== maxW)
    lastFit = { queue, maxW, fit: fitPreview(wavePreview(queue), measure, maxW) }
  return lastFit.fit
}
export function queueNextWave() {
  G.next = buildWave(G.k + 1, G.level)
}
export function takeWave() {
  const q = G.next ?? buildWave(G.k, G.level)
  G.next = null
  return q
}
export function endWave() {
  const l = G.waveLeaks
  if (l === 0) G.press *= 1.17
  else if (l >= 6) G.press *= 0.8
  else if (l >= 3) G.press *= 0.9
  if (G.lives <= 6) G.press *= 0.9
  G.press = clamp(G.press, 0.6, 2.2 + 0.05 * clamp(G.level - 4, 0, 6))
  const pay = 24 + 9 * G.k + 10 * G.level
  G.gold += pay
  addGold(TOTALS, pay)
}
