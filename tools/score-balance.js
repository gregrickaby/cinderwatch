// Scores a balance run against a baseline, per battlefield. Both files are balance.js output with V=1 B=1 (several seeds may be joined).
// Targets per battlefield: L3+ share at wave 5 not below baseline; boss got-through within one board of baseline on L0-L4 and not higher on L9+; no defeat before battlefield 3; no run ends at the cap.
// Usage: node tools/score-balance.js baseline.txt run.txt [waves per level in baseline, default 5] [waves per level in run, default 7]
const fs = require('fs'); const [bf, nf, bw = '5', nw = '7'] = process.argv.slice(2), CAP = 9;
function parse(file, W) {
  const L = {}, seeds = []; let seed = null;
  const at = l => L[Math.min(l, CAP)] = L[Math.min(l, CAP)] || { n: 0, hi: 0, tw: 0, leak: 0, pre: 0 };
  for (const ln of fs.readFileSync(file, 'utf8').split('\n')) {
    let m;
    if ((m = ln.match(/^seed (\d+): (\w+) at wave (\d+) \(([\d.]+) game minutes\)/))) { seed = { seed: +m[1], res: m[2], wave: +m[3], min: +m[4] }; seeds.push(seed); }
    else if ((m = ln.match(/^  L(\d+): .*?(boss got through)?, mid gold \d+, pre-boss gold (\d+)/))) { const e = at(+m[1]); e.n++; e.leak += m[2] ? 1 : 0; e.pre += +m[3]; }
    else if ((m = ln.match(/^  w(\d+) lost .*\[(.*)\]/))) { const w = +m[1]; if ((w - 1) % W !== 3) continue; const e = at(Math.floor((w - 1) / W)), t = m[2].split(' ').filter(Boolean); e.tw += t.length; e.hi += t.filter(x => +x[1] >= 3).length; }
  }
  return { L, seeds };
}
const B = parse(bf, +bw), N = parse(nf, +nw), pc = e => e && e.tw ? e.hi / e.tw : NaN; let ok = true;
for (const k of Object.keys(N.L).map(Number).sort((a, b) => a - b)) {
  const b = B.L[k], n = N.L[k], sb = pc(b), sn = pc(n), pass = !b || Math.round(100 * sn) >= Math.round(100 * sb);
  const lb = b && b.n ? b.leak / b.n : NaN, ln = n.n ? n.leak / n.n : NaN, gb = b && b.n ? b.pre / b.n : NaN, gn = n.n ? n.pre / n.n : NaN;
  const sp = k >= CAP ? (ln > lb ? 'leak-up' : 'ok') : k <= 4 ? (!b || !b.n ? 'no-baseline' : Math.abs(ln - lb) <= 1 / Math.min(n.n, b.n) + 1e-9 ? 'ok' : 'leak-off') : '-';
  if (!pass || sp === 'leak-up' || sp === 'leak-off') ok = false;
  console.log(`L${k}${k >= CAP ? '+' : ''} boards ${b ? b.n : 0}->${n.n}  L3+ share ${(100 * sb).toFixed(0)}%->${(100 * sn).toFixed(0)}% ${pass ? 'pass' : 'FAIL'}  boss through ${b ? b.leak : 0}->${n.leak} of ${n.n} ${sp}  pre-boss gold ${Math.round(gb)}->${Math.round(gn)}`);
}
const early = N.seeds.filter(s => s.res === 'defeat' && Math.floor((s.wave - 1) / +nw) < 3), capped = N.seeds.filter(s => s.res !== 'defeat');
console.log(`defeats before battlefield 3: ${early.length ? 'FAIL seeds ' + early.map(s => s.seed) : 'pass'}; seeds ending at the cap: ${capped.length ? 'FAIL ' + capped.map(s => s.seed) : 'none'}`);
if (early.length || capped.length) ok = false;
console.log(ok ? 'PASS' : 'FAIL');
