export type Measure = (s: string) => number

// Fraction (0..1) complete once `done` steps have finished, weighted by each step's share.
export function progressAfter(weights: number[], done: number): number {
  const total = weights.reduce((a, b) => a + b, 0)
  if (!(total > 0)) return 1
  const n = Math.max(0, Math.min(weights.length, Math.floor(done)))
  let sum = 0
  for (let i = 0; i < n; i++) sum += weights[i]!
  return sum / total
}

// Whole percent, clamped to 0..100 and never below `floor`.
export function clampPct(frac: number, floor = 0): number {
  const p = Number.isFinite(frac) ? Math.round(Math.max(0, Math.min(1, frac)) * 100) : 0
  return Math.max(p, floor)
}

export function pctText(pct: number): string {
  return pct + '%'
}

// Shortens text with "..." until its measured width fits the budget.
export function fitText(s: string, measure: Measure, budget: number): string {
  if (measure(s) <= budget) return s
  for (let n = s.length - 1; n > 0; n--) {
    const t = s.slice(0, n).trimEnd() + '...'
    if (measure(t) <= budget) return t
  }
  return '...'
}

// "LOADING (CURRENT, NEXT, ...)": the step being built now and the ones after it, fitted to the width.
export function buildLabel(names: string[], current: number, measure: Measure, budget: number) {
  const list = names.slice(Math.max(0, current))
  if (!list.length) return 'LOADING'
  for (let n = list.length; n >= 1; n--) {
    const s = 'LOADING (' + list.slice(0, n).join(', ') + (n < list.length ? ', ...' : '') + ')'
    if (measure(s) <= budget) return s
  }
  return fitText('LOADING (' + list[0] + ')', measure, budget)
}

// Greedy word wrap to a measured width; a word wider than the budget is shortened with "...".
export function wrapText(s: string, measure: Measure, budget: number): string[] {
  const lines: string[] = []
  let cur = ''
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? cur + ' ' + w : w
    if (measure(next) <= budget) cur = next
    else {
      if (cur) lines.push(cur)
      cur = fitText(w, measure, budget)
    }
  }
  if (cur) lines.push(cur)
  return lines
}
