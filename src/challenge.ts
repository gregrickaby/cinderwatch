import { wavesText } from './command-score'
import { WAVE_CAP, validWave, validateName } from './leaderboard'
import type { Challenge } from './types'

export const GAME_URL = 'https://gregrickaby.github.io/cinderwatch/'
export const INVITE_TEXT = 'Play Cinderwatch with me.'

export function challengeLink(name: string, wave: number): string {
  const w = wave > WAVE_CAP ? WAVE_CAP : wave
  return GAME_URL + '#vs=' + name + '-' + w
}

export function parseChallenge(value: string | undefined): Challenge | null {
  if (!value) return null
  const m = /^([A-Z]{3})-([1-9]\d{0,2})$/.exec(value)
  if (!m) return null
  const checked = validateName(m[1]!)
  if (!checked.ok) return null
  const wave = Number(m[2])
  if (!validWave(wave)) return null
  return { name: checked.name, wave }
}

export function beatsChallenge(ch: Challenge | null, wave: number, isPlayer: boolean): boolean {
  return !!ch && isPlayer && wave > ch.wave
}

export function challengeText(ch: Challenge): string {
  return ch.name + ' cleared ' + wavesText(ch.wave) + '. Beat it.'
}

export function beatenText(ch: Challenge): string {
  return 'You beat ' + ch.name + '! Past ' + wavesText(ch.wave) + '.'
}

export function shareText(wave: number): string {
  return 'I cleared ' + wavesText(wave) + ' in Cinderwatch. Beat it.'
}
