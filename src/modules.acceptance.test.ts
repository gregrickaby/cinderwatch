import { describe, expect, it } from 'vitest'

const files = import.meta.glob<string>('./*.ts', { query: '?raw', import: 'default', eager: true })

const sources = Object.entries(files).filter(
  ([path]) => !path.endsWith('.test.ts') && !path.endsWith('test-setup.ts'),
)

function scanned() {
  expect(sources.length).toBeGreaterThan(20)
  return sources
}

function offendingLines(pattern: RegExp): string[] {
  return scanned().flatMap(([path, text]) =>
    text
      .split('\n')
      .flatMap((line, i) => (pattern.test(line) ? [`${path}:${i + 1}: ${line.trim()}`] : [])),
  )
}

describe('game module sources', () => {
  it('no module is an IIFE namespace', () => {
    expect(offendingLines(/^export const \w+ = \((function|\(\))/)).toEqual([])
  })

  it('G, KIT and MAT are built without casts', () => {
    expect(offendingLines(/\bas (GameState|KitSet|MatSet)\b/)).toEqual([])
  })

  it('G is complete when it is declared', () => {
    const offenders = scanned().flatMap(([path, text]) =>
      [...text.matchAll(/Object\.assign\(\s*G\s*,/g)].map(
        (m) => `${path}:${text.slice(0, m.index).split('\n').length}: ${m[0]}`,
      ),
    )
    expect(offenders).toEqual([])
  })
})
