// Scores a bot run against a baseline run. Both files are balance.ts output made with V=1 B=1 (several seeds may be joined).
// Prints median defeat battlefield and mean lives lost per seed on battlefields L0-L4, old vs new, then ok or fail.
// The battlefield a seed falls on counts as 20 lives lost (a full board, the flat penalty for falling there) when it is L0-L4. Waves per level come from each file's 'waves 1-N' lines.
// Usage: node tools/score-bot.ts old.txt new.txt
import fs from 'node:fs'
interface Seed {
  seed: number
  bf: number
  lost: number
}
const [of, nf] = process.argv.slice(2)
function parse(file: string): Seed[] {
  const txt = fs.readFileSync(file, 'utf8'),
    wm = txt.match(/^  L0: waves 1-(\d+)/m)
  if (!wm) throw new Error(file + ': no "L0: waves 1-N" line (run balance.ts with B=1)')
  const W = +wm[1]! + 1,
    seeds: Seed[] = []
  let s: Seed | null = null,
    m: RegExpMatchArray | null
  for (const ln of txt.split('\n')) {
    if ((m = ln.match(/^seed (\d+): (\w+) at wave (\d+)/))) {
      s = {
        seed: +m[1]!,
        bf: Math.floor((+m[3]! - 1) / W),
        lost: m[2] === 'defeat' && Math.floor((+m[3]! - 1) / W) <= 4 ? 20 : 0,
      }
      seeds.push(s)
    } else if (
      s &&
      (m = ln.match(/^  L(\d+): waves 1-\d+ lost (\d+), boss wave lost (\d+)/)) &&
      +m[1]! <= 4
    )
      s.lost += +m[2]! + +m[3]!
  }
  return seeds
}
const med = (a: number[]) => {
  a = a.slice().sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1)
const O = parse(of!),
  N = parse(nf!),
  mo = med(O.map((s) => s.bf)),
  mn = med(N.map((s) => s.bf)),
  lo = avg(O.map((s) => s.lost)),
  ln = avg(N.map((s) => s.lost))
console.log(
  `seeds ${O.length}->${N.length}  median defeat battlefield ${mo} -> ${mn}  lives lost L0-L4 per seed ${lo.toFixed(2)} -> ${ln.toFixed(2)}`,
)
const why: string[] = []
if (!(mn > mo)) why.push(`median ${mn} not above ${mo}`)
if (!(ln < lo)) why.push(`lives lost ${ln.toFixed(2)} not below ${lo.toFixed(2)}`)
console.log(why.length ? 'fail: ' + why.join('; ') : 'ok')
