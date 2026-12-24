// Compares a balance run from before tower jams with one after. Both files are balance.ts output made with V=1 B=1, and the after run with JAMS=1.
// Prints each run's defeat battlefields (counted from 1), whether the first two battlefields played the same, and the warnings and jams per battlefield from the third on.
// Usage: node tools/jam-summary.ts before.txt after.txt
import fs from 'node:fs'
interface Tally {
  jams: number
  warnings: number
}
interface Seed {
  seed: number
  res: string
  wave: number
  /** The L0 and L1 lines and their wave lines. */
  early: string[]
}
interface Run {
  seeds: Seed[]
  wpl: number
  /** Totals per battlefield number. L9 includes later ones. */
  fields: Record<number, { boards: number; sapper: Tally; gargoyle: Tally }>
}
const CAP = 9
const [beforeFile, afterFile] = process.argv.slice(2)
if (!beforeFile || !afterFile) {
  console.error('Usage: node tools/jam-summary.ts before.txt after.txt')
  process.exit(2)
}

function parse(file: string): Run {
  const text = fs.readFileSync(file, 'utf8'),
    wm = text.match(/^ {2}L0: waves 1-(\d+)/m)
  if (!wm) throw new Error(file + ': no "L0: waves 1-N" line (run balance.ts with B=1)')
  const run: Run = { seeds: [], wpl: +wm[1]! + 1, fields: {} }
  let seed: Seed | undefined
  for (const line of text.split('\n')) {
    let m: RegExpMatchArray | null
    if ((m = line.match(/^seed (\d+): (\w+) at wave (\d+)/))) {
      seed = { seed: +m[1]!, res: m[2]!, wave: +m[3]!, early: [] }
      run.seeds.push(seed)
    } else if ((m = line.match(/^ {2}jams L(\d+): sapper (\d+) of (\d+).*gargoyle (\d+) of (\d+)/)))
      addJams(run, m.slice(1).map(Number))
    else if ((m = line.match(/^ {2}(L[01]:|w(\d+) )/)) && (!m[2] || +m[2] <= 2 * run.wpl))
      seed?.early.push(line)
  }
  return run
}

function addJams(run: Run, [level, sj, sw, gj, gw]: number[]) {
  const e = (run.fields[Math.min(level!, CAP)] ||= {
    boards: 0,
    sapper: { jams: 0, warnings: 0 },
    gargoyle: { jams: 0, warnings: 0 },
  })
  e.boards++
  e.sapper.jams += sj!
  e.sapper.warnings += sw!
  e.gargoyle.jams += gj!
  e.gargoyle.warnings += gw!
}

function outcomes(name: string, run: Run) {
  const lost = run.seeds
      .filter((s) => s.res === 'defeat')
      .map((s) => Math.floor((s.wave - 1) / run.wpl) + 1),
    all = run.seeds.map((s) => Math.floor((s.wave - 1) / run.wpl) + 1).sort((a, b) => a - b),
    mid = all.length >> 1,
    median = all.length % 2 ? all[mid]! : (all[mid - 1]! + all[mid]!) / 2,
    mean = all.reduce((a, b) => a + b, 0) / all.length,
    share = (n: number) => Math.round((100 * n) / run.seeds.length) + '%'
  const capped = run.seeds.length - lost.length
  console.log(
    `${name}: ${run.seeds.length} seeds, median ${median}, mean ${mean.toFixed(2)}, lost on 1-3 ${share(lost.filter((b) => b <= 3).length)}, past 8 ${share(all.filter((b) => b > 8).length)}` +
      (capped ? `, ${capped} at the cap` : ''),
  )
}

function earlyDiff(before: Run, after: Run) {
  for (const a of after.seeds) {
    const b = before.seeds.find((s) => s.seed === a.seed)
    if (!b) return `seed ${a.seed} is not in the before file`
    const n = Math.max(a.early.length, b.early.length)
    for (let i = 0; i < n; i++)
      // A run with jams may name the rewards or not, so the lines are compared whole.
      if (a.early[i] !== b.early[i])
        return `differ at seed ${a.seed}:\n  before ${b.early[i]?.trim()}\n  after  ${a.early[i]?.trim()}`
  }
  return 'match'
}

const before = parse(beforeFile),
  after = parse(afterFile)
outcomes('before', before)
outcomes('after', after)
console.log('first two battlefields: ' + earlyDiff(before, after))
for (const k of Object.keys(after.fields)
  .map(Number)
  .sort((a, b) => a - b)) {
  const e = after.fields[k]!,
    part = (name: string, t: Tally) => `${name} ${t.jams}/${t.warnings}`
  console.log(
    `battlefield ${k + 1}${k === CAP ? '+' : ''}: ${e.boards} boards, ${part('sapper', e.sapper)}, ${part('gargoyle', e.gargoyle)}, ${((e.sapper.jams + e.gargoyle.jams) / e.boards).toFixed(2)} jams per board`,
  )
}
