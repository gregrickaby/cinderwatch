export interface CommandScore {
  cleared: number
  open: boolean
  first: boolean
  held: boolean
}

export const BEST_KEY = 'cinderwatch.bestCleared'

export function newScore(): CommandScore {
  return { cleared: 0, open: false, first: false, held: false }
}

export const SCORE = newScore()

// A battlefield's first wave only needs command when it clears.
function close(s: CommandScore, inCommand: boolean): void {
  if (s.open && inCommand && (s.first || s.held)) s.cleared++
  s.open = false
}

export function waveStarted(s: CommandScore, first: boolean, inCommand: boolean): void {
  close(s, inCommand)
  s.open = true
  s.first = first
  s.held = inCommand
}

export function waveCleared(s: CommandScore, inCommand: boolean): void {
  close(s, inCommand)
}

export function commandLost(s: CommandScore): void {
  s.held = false
}

export function resetScore(s: CommandScore): void {
  Object.assign(s, newScore())
}

export function bestRun(best: number, s: CommandScore): number {
  return Math.max(best, s.cleared)
}

export function wavesText(n: number): string {
  return n + (n === 1 ? ' wave' : ' waves')
}
