// The windows the leaderboard and share checks draw the initials form in.

/** A window's pointer, pixel ratio and safe area insets in CSS px. */
export interface Screen {
  mouse?: boolean
  ratio?: number
  insets?: { top: number; bottom: number }
}

// Short upright windows at fractional and high pixel ratios, and with safe area insets.
export const RATIOS: [string, number, number, Screen][] = [
  ['360x440 mouse 1.5', 360, 440, { mouse: true, ratio: 1.5 }],
  ['360x400 mouse 1.5', 360, 400, { mouse: true, ratio: 1.5 }],
  ['320x480 mouse 1.5', 320, 480, { mouse: true, ratio: 1.5 }],
  ['500x400 mouse 1.5', 500, 400, { mouse: true, ratio: 1.5 }],
  ['360x400 touch 1.5', 360, 400, { ratio: 1.5 }],
  ['412x400 touch 2.625', 412, 400, { ratio: 2.625 }],
  ['360x400 touch 2.5', 360, 400, { ratio: 2.5 }],
  ['360x400 touch 3 insets', 360, 400, { ratio: 3, insets: { top: 47, bottom: 34 } }],
]
