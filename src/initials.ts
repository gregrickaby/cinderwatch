import { NAME_LENGTH } from './leaderboard'

export interface Initials {
  letters: number[]
  cursor: number
}

const A = 65
const SPAN = 26

export function newInitials(): Initials {
  return { letters: Array.from({ length: NAME_LENGTH }, () => 0), cursor: 0 }
}

export function cycleLetter(s: Initials, delta: number): Initials {
  const letters = s.letters.slice()
  letters[s.cursor] = (((letters[s.cursor]! + delta) % SPAN) + SPAN) % SPAN
  return { letters, cursor: s.cursor }
}

export function selectLetter(s: Initials, i: number): Initials {
  return { letters: s.letters, cursor: Math.min(NAME_LENGTH - 1, Math.max(0, i)) }
}

export function moveCursor(s: Initials, delta: number): Initials {
  return selectLetter(s, s.cursor + delta)
}

export function setLetter(s: Initials, ch: string): Initials {
  const c = ch.toUpperCase()
  if (!/^[A-Z]$/.test(c)) return s
  const letters = s.letters.slice()
  letters[s.cursor] = c.charCodeAt(0) - A
  return moveCursor({ letters, cursor: s.cursor }, 1)
}

export function initialsName(s: Initials): string {
  return s.letters.map((n) => String.fromCharCode(A + n)).join('')
}
