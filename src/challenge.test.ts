import { describe, expect, it } from 'vitest'
import {
  GAME_URL,
  INVITE_TEXT,
  beatsChallenge,
  beatenText,
  challengeLink,
  challengeText,
  parseChallenge,
  shareText,
} from './challenge'
import { BLOCKED } from './leaderboard'

describe('challenge', () => {
  it('parses a name and wave', () => {
    expect(parseChallenge('ZQX-12')).toEqual({ name: 'ZQX', wave: 12 })
  })
  it('rejects an empty value', () => {
    expect(parseChallenge(undefined)).toBeNull()
    expect(parseChallenge('')).toBeNull()
  })
  it('rejects malformed values', () => {
    for (const v of ['ZQ-12', 'ZQXX-12', 'Z1X-12', 'zqx-12', 'ZQX-12-5', '<b>-12'])
      expect(parseChallenge(v)).toBeNull()
  })
  it('rejects a blocked name', () => {
    expect(parseChallenge(BLOCKED[0]! + '-12')).toBeNull()
  })
  it('rejects waves outside 1 to 500', () => {
    for (const v of [
      'ZQX-0',
      'ZQX--1',
      'ZQX-1.5',
      'ZQX-501',
      'ZQX-012',
      'ZQX-1e1',
      'ZQX- 12',
      'ZQX-0x0C',
    ])
      expect(parseChallenge(v)).toBeNull()
  })
  it('accepts the wave cap', () => {
    expect(parseChallenge('ZQX-500')).toEqual({ name: 'ZQX', wave: 500 })
  })
  it('round-trips a link', () => {
    const link = challengeLink('ZQX', 12)
    expect(link).toBe(GAME_URL + '#vs=ZQX-12')
    expect(parseChallenge(link.slice(link.indexOf('#vs=') + 4))).toEqual({
      name: 'ZQX',
      wave: 12,
    })
  })
  it('clamps a link wave above the cap', () => {
    const link = challengeLink('ZQX', 501)
    expect(link).toBe(GAME_URL + '#vs=ZQX-500')
    expect(parseChallenge(link.slice(link.indexOf('#vs=') + 4))).toEqual({
      name: 'ZQX',
      wave: 500,
    })
  })
  it('beats a challenge only in the player run past the target', () => {
    const ch = parseChallenge('ZQX-12')!
    expect(beatsChallenge(ch, 12, true)).toBe(false)
    expect(beatsChallenge(ch, 11, true)).toBe(false)
    expect(beatsChallenge(ch, 13, true)).toBe(true)
    expect(beatsChallenge(ch, 13, false)).toBe(false)
    expect(beatsChallenge(null, 13, true)).toBe(false)
  })
  it('writes the challenge, beaten and share text', () => {
    const ch = parseChallenge('ZQX-12')!
    expect(challengeText(ch)).toBe('ZQX reached wave 12. Beat it.')
    expect(beatenText(ch)).toBe('You beat ZQX! Past wave 12.')
    expect(shareText(12)).toBe('I reached wave 12 in Cinderwatch. Beat it.')
    expect(INVITE_TEXT).toBe('Play Cinderwatch with me.')
  })
})
