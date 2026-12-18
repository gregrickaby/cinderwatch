// Scores a balance run against a baseline, per battlefield. Both files are balance.ts output with V=1 B=1 (several seeds may be joined).
// Targets: median battlefield reached within 1 of baseline; boss got-through on L0-L4 within 2 boards of baseline (scaled by board count); defeats before battlefield 3 between baseline-1 and baseline+2; L3+ share at wave 5 not more than 5 points below baseline.
// Usage: node tools/score-balance.ts baseline.txt run.txt [waves per level in baseline, default 5] [waves per level in run, default 7]
import fs from 'node:fs'
interface Bucket {
  n: number
  hi: number
  tw: number
  leak: number
  pre: number
}
interface Seed {
  seed: number
  res: string
  wave: number
  min: number
}
interface Parsed {
  L: Record<number, Bucket>
  seeds: Seed[]
}
const [bf, nf, bw = '5', nw = '7'] = process.argv.slice(2),
  CAP = 9
function parse(file: string, W: number): Parsed {
  const L: Record<number, Bucket> = {},
    seeds: Seed[] = []
  let seed: Seed | null = null
  const at = (l: number): Bucket =>
    (L[Math.min(l, CAP)] = L[Math.min(l, CAP)] || { n: 0, hi: 0, tw: 0, leak: 0, pre: 0 })
  for (const ln of fs.readFileSync(file, 'utf8').split('\n')) {
    let m: RegExpMatchArray | null
    if ((m = ln.match(/^seed (\d+): (\w+) at wave (\d+) \(([\d.]+) game minutes\)/))) {
      seed = { seed: +m[1]!, res: m[2]!, wave: +m[3]!, min: +m[4]! }
      seeds.push(seed)
    } else if (
      (m = ln.match(/^  L(\d+): .*?(boss got through)?, mid gold \d+, pre-boss gold (\d+)/))
    ) {
      const e = at(+m[1]!)
      e.n++
      e.leak += m[2] ? 1 : 0
      e.pre += +m[3]!
    } else if ((m = ln.match(/^  w(\d+) lost .*\[(.*)\]/))) {
      const w = +m[1]!
      if ((w - 1) % W !== 3) continue
      const e = at(Math.floor((w - 1) / W)),
        t = m[2]!.split(' ').filter(Boolean)
      e.tw += t.length
      e.hi += t.filter((x) => +x[1]! >= 3).length
    }
  }
  return { L, seeds }
}
const B = parse(bf!, +bw),
  N = parse(nf!, +nw),
  pc = (e: Bucket | undefined) => (e && e.tw ? e.hi / e.tw : NaN)
let ok = true
for (const k of Object.keys(N.L)
  .map(Number)
  .sort((a, b) => a - b)) {
  const b = B.L[k],
    n = N.L[k]!,
    sb = pc(b),
    sn = pc(n),
    pass = !b || Math.round(100 * sn) >= Math.round(100 * sb) - 5
  const lb = b && b.n ? b.leak / b.n : NaN,
    gb = b && b.n ? b.pre / b.n : NaN,
    gn = n.n ? n.pre / n.n : NaN
  const sp =
    k >= CAP
      ? '-'
      : k <= 4
        ? !b || !b.n
          ? 'no-baseline'
          : Math.abs(n.leak - Math.round(lb * n.n)) <= 2
            ? 'ok'
            : 'leak-off'
        : '-'
  if (!pass || sp === 'leak-off') ok = false
  console.log(
    `L${k}${k >= CAP ? '+' : ''} boards ${b ? b.n : 0}->${n.n}  L3+ share ${(100 * sb).toFixed(0)}%->${(100 * sn).toFixed(0)}% ${pass ? 'pass' : 'FAIL'}  boss through ${b ? b.leak : 0}->${n.leak} of ${n.n} ${sp}  pre-boss gold ${Math.round(gb)}->${Math.round(gn)}`,
  )
}
const med = (S: Parsed, W: number) => {
  const a = S.seeds.map((s) => Math.floor((s.wave - 1) / W)).sort((x, y) => x - y),
    m = a.length >> 1
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2
}
const early = (S: Parsed, W: number) =>
    S.seeds
      .filter((s) => s.res === 'defeat' && Math.floor((s.wave - 1) / W) < 3)
      .map((s) => s.seed),
  eb = early(B, +bw),
  en = early(N, +nw)
const mb = med(B, +bw),
  mn = med(N, +nw),
  medOk = Math.abs(mn - mb) <= 1,
  earlyOk = en.length >= eb.length - 1 && en.length <= eb.length + 2
console.log(`median battlefield reached: ${mb} -> ${mn} ${medOk ? 'pass' : 'FAIL'}`)
console.log(
  `defeats before battlefield 3: ${eb.length} -> ${en.length} (seeds ${en.join(',') || 'none'}) ${earlyOk ? 'pass' : 'FAIL'}`,
)
const capped = N.seeds.filter((s) => s.res !== 'defeat')
if (capped.length) console.log('seeds ending at the cap: ' + capped.map((s) => s.seed))
if (!medOk || !earlyOk) ok = false
console.log(ok ? 'PASS' : 'FAIL')
