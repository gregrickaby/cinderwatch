import { describe, expect, it } from 'vitest'
import {
  cycleLetter,
  initialsName,
  moveCursor,
  newInitials,
  selectLetter,
  setLetter,
} from './initials'

describe('initials', () => {
  it('starts at AAA with the cursor on the first letter', () => {
    const s = newInitials()
    expect(initialsName(s)).toBe('AAA')
    expect(s.cursor).toBe(0)
  })
  it('cycles the current letter up and down with wrap', () => {
    let s = newInitials()
    s = cycleLetter(s, 1)
    expect(initialsName(s)).toBe('BAA')
    s = cycleLetter(s, -1)
    s = cycleLetter(s, -1)
    expect(initialsName(s)).toBe('ZAA')
    s = cycleLetter(s, 1)
    expect(initialsName(s)).toBe('AAA')
  })
  it('moves the cursor and stops at both ends', () => {
    let s = newInitials()
    s = moveCursor(s, -1)
    expect(s.cursor).toBe(0)
    s = moveCursor(s, 1)
    s = moveCursor(s, 1)
    s = moveCursor(s, 1)
    expect(s.cursor).toBe(2)
    s = cycleLetter(s, 2)
    expect(initialsName(s)).toBe('AAC')
  })
  it('selects a letter slot', () => {
    expect(selectLetter(newInitials(), 2).cursor).toBe(2)
    expect(selectLetter(newInitials(), 9).cursor).toBe(2)
    expect(selectLetter(newInitials(), -4).cursor).toBe(0)
  })
  it('sets a letter by character and ignores other characters', () => {
    let s = setLetter(newInitials(), 'q')
    expect(initialsName(s)).toBe('QAA')
    expect(s.cursor).toBe(1)
    s = setLetter(s, '7')
    expect(initialsName(s)).toBe('QAA')
    s = setLetter(s, 'z')
    s = setLetter(s, 'x')
    expect(initialsName(s)).toBe('QZX')
    expect(s.cursor).toBe(2)
  })
  it('does not change the state it was given', () => {
    const s = newInitials()
    cycleLetter(s, 1)
    moveCursor(s, 1)
    expect(initialsName(s)).toBe('AAA')
    expect(s.cursor).toBe(0)
  })
})
