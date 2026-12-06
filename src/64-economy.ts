import { G, TOWER_PATHS, type Tower } from './60-towers'

export const COST_K = 0.35
export function costMul() {
  return 1 + COST_K * Math.max(0, G.level - 3)
}
export function baseUpgradeCost(t: Tower, pi?: number) {
  return t.lvl < 2 ? t.def.cost[t.lvl + 1] : t.lvl === 2 ? TOWER_PATHS[t.kind]![pi || 0]!.cost : 0
}
export function upgradeCost(t: Tower, pi?: number) {
  const c = baseUpgradeCost(t, pi),
    m = costMul()
  return m === 1 ? c : Math.round((c! * Math.round(m * 100)) / 500) * 5
}
