import { PI } from './00-util'
import type { CamZoomAnim } from './types'

export const CAM = {
  yaw: PI / 4,
  elev: (38 * PI) / 180,
  dist: 90,
  x: 0,
  y: 0,
  z: 0,
  zoom: 1,
  fx: 0,
  fz: 0,
  sx: 0,
  sz: 0,
  man: false,
  mx: 0,
  mz: 0,
  mzoom: 1,
  base: 27,
  aspect: 1.6,
  za: null as CamZoomAnim | null,
}
