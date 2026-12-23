export interface CommandScore {
  cleared: number
  open: boolean
  first: boolean
  held: boolean
}

export function newScore(): CommandScore {
  return { cleared: 0, open: false, first: false, held: false }
}

export function waveStarted(_s: CommandScore, _first: boolean, _inCommand: boolean): void {}

export function waveCleared(_s: CommandScore, _inCommand: boolean): void {}

export function commandLost(_s: CommandScore): void {}

export function resetScore(_s: CommandScore): void {}

export function bestRun(best: number, _s: CommandScore): number {
  return best
}
