// Gold pile by battlefield: median pre-boss gold, starting gold, and the share of towers at level 4 on the last wave before the boss.
// Pre-boss gold counts boards that were cleared; the maxed share counts every board that reached the boss.
// Usage: node tools/gold-by-level.ts run1.txt [run2.txt ...]   (balance.ts output made with V=1 B=1)
import fs from 'node:fs'
interface Bucket {
  g: number[]
  mx: number[]
  n: number[]
}
const by: Record<string, Bucket> = {}
for (const f of process.argv.slice(2)) {
  const txt = fs.readFileSync(f, 'utf8'),
    wm = txt.match(/^  L0: waves 1-(\d+)/m)
  if (!wm) throw new Error(f + ': no "L0: waves 1-N" line (run balance.ts with B=1)')
  const W = +wm[1]! + 1
  for (const ln of txt.split('\n')) {
    let m: RegExpMatchArray | null
    if ((m = ln.match(/^  L(\d+): .*pre-boss gold (\d+)/))) {
      ;(by[m[1]!] = by[m[1]!] || { g: [], mx: [], n: [] }).g.push(+m[2]!)
    }
    if ((m = ln.match(/^  w(\d+) .*\[(.*)\]/)) && (+m[1]! - 1) % W === W - 2 && m[2]) {
      const L = Math.floor((+m[1]! - 1) / W),
        t = m[2].split(' ')
      const b = (by[L] = by[L] || { g: [], mx: [], n: [] })
      b.mx.push(t.filter((x) => x[1] === '4').length / t.length)
      b.n.push(t.length)
    }
  }
}
const med = (a: number[]) => {
  a = a.slice().sort((x, y) => x - y)
  const m = a.length >> 1
  return !a.length ? NaN : a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2
}
for (const L of Object.keys(by).sort((a, b) => +a - +b)) {
  const b = by[L]!
  console.log(
    `L${L} cleared=${b.g.length} reachedBoss=${b.n.length} start=${300 + 80 * Math.min(+L, 10) + 30 * Math.max(0, +L - 10)} preBoss med=${med(b.g)} maxedShare med=${med(b.mx).toFixed(2)} towers med=${med(b.n)}`,
  )
}
