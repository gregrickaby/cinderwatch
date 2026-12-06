import { clamp } from './00-util'
import { R } from './20-post'
import { G } from './60-towers'
import { CAM } from './84-cam-state'

function camGrab() {
  if (!CAM.man) {
    CAM.man = true
    CAM.mx = CAM.x
    CAM.mz = CAM.z
    CAM.mzoom = CAM.zoom
  }
}
export function camZoomMin() {
  return Math.min(1, (CAM.base * CAM.aspect) / 56, CAM.base / 46)
}
export function camPan(dx: number, dy: number) {
  if (G.phase === 'crumble' || G.phase === 'rise' || G.phase === 'clear') return
  camGrab()
  const upp = (CAM.base * CAM.aspect) / CAM.mzoom / R.dw,
    se = Math.sin(CAM.elev),
    sy = Math.sin(CAM.yaw),
    cy = Math.cos(CAM.yaw),
    du = dx * upp,
    dv = -dy * upp
  CAM.mx = clamp(CAM.mx - cy * du + (sy * dv) / se, -17, 17)
  CAM.mz = clamp(CAM.mz + sy * du + (cy * dv) / se, -17, 17)
}
export function camZoomAt(f: number, px: number, py: number) {
  if (G.phase === 'crumble' || G.phase === 'rise' || G.phase === 'clear') return
  camGrab()
  const z0 = CAM.mzoom,
    z1 = clamp(z0 * f, camZoomMin(), 3),
    k = 1 - z0 / z1,
    upp = (CAM.base * CAM.aspect) / z0 / R.dw
  const a = (px - R.dw / 2) * upp * k,
    b = (-(py - R.dh / 2) * upp * k) / Math.sin(CAM.elev),
    sy = Math.sin(CAM.yaw),
    cy = Math.cos(CAM.yaw)
  CAM.mx = clamp(CAM.mx + cy * a - sy * b, -17, 17)
  CAM.mz = clamp(CAM.mz - sy * a - cy * b, -17, 17)
  CAM.mzoom = z1
}
export function camReset() {
  CAM.man = false
  CAM.za = null
}
export function camZoomTo(z: number, px?: number, py?: number, rate?: number) {
  CAM.za = {
    to: clamp(z, camZoomMin(), 3),
    px: px === undefined ? R.dw / 2 : px,
    py: py === undefined ? R.dh / 2 : py,
    rate,
  }
}
export function camZoomNow() {
  return CAM.za ? CAM.za.to : CAM.man ? CAM.mzoom : CAM.zoom
}
export function camZoomBy(f: number) {
  camZoomTo(camZoomNow() * f)
}
