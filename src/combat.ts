import { lerp, rnd, rr } from './util'
import { pathAt } from './terrain'
import { fxSparks, fxTimed } from './fx'
import { G, type Tower, _ap } from './towers'
import { killMonster } from './monsters'
import { runEffects } from './economy'
import type { Monster } from './types'

export function slowMonster(m: Monster, f: number, t: number) {
  if (m.def.boss) {
    f *= 0.4
    t *= 0.6
  }
  if (m.def.slowRes) f *= 1 - m.def.slowRes
  m.slowF = Math.max(m.slowF, f)
  m.slowT = Math.max(m.slowT, t)
}
export function hitMonster(
  m: Monster,
  dmg: number,
  kind: string,
  dx: number,
  dz: number,
  tower: Tower | null,
  pierce = 0,
) {
  if (m.dead || m.hp <= 0) return false
  if (tower) dmg *= runEffects().damage
  if (m.eth) {
    if (kind === 'arrow' || kind === 'sword') {
      if (rnd() < 0.5)
        fxTimed(
          0,
          m.x + rr(-0.2, 0.2),
          m.y + m.hitH + rr(-0.2, 0.3),
          m.z + rr(-0.2, 0.2),
          0.5,
          0.5,
          0.5,
          0.9,
          1.8,
          0.7,
          0.18,
        )
      return false
    }
    dmg *= 0.5
  }
  if (kind === 'arrow' && m.def.armor) {
    dmg *= lerp(m.def.armor, 1, pierce)
    if (rnd() < 0.6 - pierce * 0.5) {
      fxSparks(m.x, m.y + m.hitH, m.z, 3, 3, 2.4, 2.2, 1.6, { size: 0.05 })
    }
  }
  m.hp -= dmg
  m.flash = 1
  m.flinch = m.def.boss ? Math.max(m.flinch, 0.25) : 1
  m.hitAt = G.t
  const kb =
    (kind === 'blast' ? 2.6 : kind === 'sword' ? 1.3 : kind === 'arrow' ? 0.7 : 0.2) /
    Math.sqrt(m.mass)
  if (!m.fly && (dx || dz)) {
    const p = pathAt(G.B, m.s, _ap)
    m.ks += (dx * p.tx + dz * p.tz) * kb
    m.kl += (-dx * p.tz + dz * p.tx) * kb
  }
  if (tower) {
    tower.dealt += dmg
    tower.recent += dmg
  }
  if (m.hp <= 0) {
    killMonster(m, kind, dx, dz, tower)
    return true
  }
  return false
}
export function burnMonster(m: Monster, dmg: number, tower: Tower, kind: string) {
  if (m.dead || m.hp <= 0 || m.dying) return
  if (tower) dmg *= runEffects().damage
  m.hp -= dmg
  m.hitAt = G.t
  m.flash = Math.max(m.flash, 0.3)
  if (tower) {
    tower.dealt += dmg
    tower.recent += dmg
  }
  if (m.hp <= 0) killMonster(m, kind, 0, 0, tower)
}
export function poisonMonster(m: Monster, dps: number, t: number, tower: Tower | null) {
  if (tower) dps *= runEffects().damage
  if (dps >= (m.poisonD || 0) || m.poisonT! < 0.5) {
    m.poisonD = dps
    m.poisonBy = tower
  }
  m.poisonT = Math.max(m.poisonT || 0, t)
}
