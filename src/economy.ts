import { effects, type Effects, type Rewards } from './rewards'
import { G, TOWER, TOWER_PATHS, type Tower } from './towers'
import type { TowerDef } from './types'

export const COST_K = 0.35

let _for: Rewards | null = null
let _effects: Effects
/** What the run's rewards change. Read every frame, so it is worked out once per set of rewards. */
export function runEffects(): Effects {
  if (_for !== G.rewards) _effects = effects((_for = G.rewards))
  return _effects
}
// A price a reward or the battlefield has changed, in steps of 5.
function price(base: number, m: number) {
  return Math.max(5, Math.round((base * Math.round(m * 100)) / 500) * 5)
}
export function buildCost(kind: string) {
  const c = TOWER[kind]!.cost[0]!,
    m = runEffects().towerCost
  return m === 1 ? c : price(c, m)
}
export function towerRange(d: TowerDef, lvl: number) {
  return d.range[lvl]! * runEffects().range
}
/** The ring around a tower or pad. The range reward doesn't change how far guards fight. */
export function ringRange(kind: string, d: TowerDef, lvl: number) {
  return kind === 'guard' ? d.range[lvl]! : towerRange(d, lvl)
}
export function costMul() {
  return 1 + COST_K * Math.max(0, G.level - 3)
}
export function baseUpgradeCost(t: Tower, pi?: number) {
  return t.lvl < 2 ? t.def.cost[t.lvl + 1] : t.lvl === 2 ? TOWER_PATHS[t.kind]![pi || 0]!.cost : 0
}
export function upgradeCost(t: Tower, pi?: number) {
  const c = baseUpgradeCost(t, pi),
    m = costMul() * runEffects().upgradeCost
  return m === 1 || !c ? c : price(c, m)
}
