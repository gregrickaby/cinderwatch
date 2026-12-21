import { clamp } from './util'
import { R } from './post'
import * as AU from './audio'
import { CAM } from './cam-state'

export function sfx(name: string, x: number, z: number, gain = 1, p = 0) {
  if (!AU.state.ready) return
  const dx = x - CAM.x,
    dz = z - CAM.z,
    u = dx * Math.cos(CAM.yaw) - dz * Math.sin(CAM.yaw)
  AU.play(
    name,
    clamp(u / ((R.viewW || 40) * 0.5), -1, 1) * 0.75,
    gain * clamp(1.12 - Math.hypot(dx, dz) / 46, 0.4, 1) * (0.72 + 0.28 * CAM.zoom),
    p,
  )
}
