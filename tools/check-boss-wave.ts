// Boss wave check: from the blow that kills a boss nothing more comes out of the cave, with escorts still queued or reinforcements due, while the monsters on the road stay and the wave pays once they are gone or after 40 s. A boss that reaches the beacon, or has not come out yet, leaves the queue alone, and one that takes the last life leaves no boss drone for the next run.
// Usage: node tools/check-boss-wave.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import { launchChrome } from './chrome.ts'
import { servePage, type Served } from './serve.ts'

const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Shared by every case, in the page. `k=6` makes the game start wave 7 itself.
// A cave spawn is a new monster with `pop` 0: splits and summons start with `pop` 1.
// The AI never gets to think, so no tower or footman touches the road.
const PRELUDE = `const c = __cw, G = c.G, fails = [], seen = new Set(G.mons), DT = 1 / 30;
c.AI.think = 1e9;
const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
const step = () => { c.step(DT); const out = G.mons.filter(m => !seen.has(m) && !m.pop); for (const m of G.mons) seen.add(m); return out; };
const live = () => G.mons.filter(m => !m.dead);
const hit = m => c.hitMonster(m, 1e9, 'blast', 0, 0, null);
const bossOut = () => G.mons.find(m => m.def.boss && !m.dead);
const startBossWave = () => { for (let i = 0; i < 300 && !(G.spawning && G.bossWave); i++) step(); return check(G.phase === 'play' && G.spawning && G.bossWave && G.k === c.WPL, 'setup: no boss wave, phase ' + G.phase + ' wave ' + G.k); };
const toBoss = () => { if (!startBossWave()) return null; for (let i = 0; i < 300 && !bossOut(); i++) step(); const b = bossOut(); check(!!b, 'setup: no boss after 10 s'); return b; };
const kill = b => { check(b.hp > 0 && !(b.dying > 0), 'setup: boss not alive before the kill'); hit(b); return check(b.dying > 0 && !b.dead, 'setup: the hit did not kill the boss, hp ' + b.hp); };`

// Cases 1 and 3, and the wave pay, from one kill. Bounties are zeroed so only the wave pay moves gold.
const killed = (manual: boolean) => `
c.UI.setManual(${manual});
const boss = toBoss();
if (boss) {
  const queued = G.queue.length, road = live().filter(m => m !== boss), hp = road.map(m => m.hp);
  check(queued > 0, 'case 1 setup: queue empty at the kill');
  check(road.length > 0, 'case 3 setup: nothing on the road at the kill');
  check(c.UI.manual === ${manual}, 'setup: wrong commander, manual ' + c.UI.manual);
  G.bountyMul = 0;
  const gold = G.gold, pay = 24 + 9 * G.k + 10 * G.level, paid = [];
  if (kill(boss)) {
    let spawned = 0, mostQueued = 0, last = gold;
    const watch = () => {
      spawned += step().length;
      if (G.phase === 'play') mostQueued = Math.max(mostQueued, G.queue.length);
      if (G.gold !== last) { paid.push(G.gold - last); last = G.gold; }
    };
    for (let i = 0; i < 150; i++) watch();
    check(boss.dead, 'case 3 setup: boss still falling after 150 steps');
    const lost = road.filter((m, i) => m.dead || m.hp !== hp[i] || !G.mons.includes(m)).length;
    check(lost === 0, 'case 3: ' + lost + ' of ' + road.length + ' road monsters did not survive the kill');
    check(G.phase === 'play', 'case 3: phase ' + G.phase + ' with ' + live().length + ' monsters alive');
    let early = 0;
    for (let i = 0; i < 1800 && G.phase === 'play'; i++) {
      live().forEach(hit);
      watch();
      if (G.phase === 'clear' && live().length) early = live().length;
    }
    check(G.phase === 'clear', 'case 3: phase ' + G.phase + ', not clear, 60 s after killing the road');
    check(!early, 'case 3: cleared with ' + early + ' monsters alive');
    for (let i = 0; i < 30; i++) watch();
    check(mostQueued === 0, 'case 1: ' + mostQueued + ' still queued after the kill (' + queued + ' at the kill)');
    check(spawned === 0, 'case 1: ' + spawned + ' came out of the cave after the kill');
    check(paid.length === 1 && paid[0] === pay, 'pay: gold moved by [' + paid.join(', ') + '], wanted ' + pay + ' once');
  }
}`

const REINFORCE = `
const boss = toBoss();
if (boss) {
  G.queue.length = 0;
  G.trickle = 0.01;
  const n = G.trickleN;
  check(n < 9 && G.queue.length === 0, 'case 2 setup: queue ' + G.queue.length + ', reinforcements sent ' + n);
  if (kill(boss)) {
    let steps = 0, spawned = 0, mostQueued = 0, droned = 0;
    while (boss.dying > 0 && !boss.dead && steps < 300) {
      spawned += step().length;
      mostQueued = Math.max(mostQueued, G.queue.length);
      if (G.bossAlive) droned++;
      steps++;
    }
    check(boss.dead && steps >= 56, 'case 2 setup: the fall took ' + steps + ' steps');
    const sent = G.trickleN - n;
    check(!sent && !mostQueued && !spawned, 'case 2: during the fall ' + sent + ' reinforcement groups were sent, up to ' + mostQueued + ' queued, ' + spawned + ' came out');
    check(!droned, 'case 2: the boss drone played for ' + droned + ' steps of the fall');
  }
}`

const LEAK = `
G.lives = G.maxLives = 999;
const boss = toBoss();
if (boss) {
  const queued = G.queue.length;
  check(queued > 0, 'case 4 setup: queue empty before the boss leaks');
  boss.s = G.B.L - 0.2;
  let spawned = 0;
  for (let i = 0; i < 150 && !boss.dead; i++) spawned += step().length;
  check(boss.dead && !(boss.dying > 0) && G.waveLeaks > 0 && G.lives <= 999 - boss.def.lives, 'case 4 setup: the boss did not leak, lives ' + G.lives);
  check(G.queue.length > 0, 'case 4 setup: queue empty once the boss leaked');
  for (let i = 0; i < 2700 && G.spawning; i++) spawned += step().length;
  check(spawned === queued, 'case 4: ' + spawned + ' of ' + queued + ' queued escorts came out after the boss reached the beacon');
}`

const NOT_YET = `
if (startBossWave()) {
  for (let i = 0; i < 30; i++) step();
  const queued = G.queue.length;
  check(!bossOut() && G.waveT < 2.2 && G.queue.some(e => c.MON[e.type].boss), 'case 5 setup: boss not waiting in the queue at ' + G.waveT.toFixed(2) + ' s');
  let spawned = 0;
  for (let i = 0; i < 90 && !bossOut(); i++) spawned += step().length;
  check(!!bossOut(), 'case 5: the boss did not come out, ' + G.waveT.toFixed(2) + ' s into the wave');
  check(spawned + G.queue.length === queued, 'case 5: ' + queued + ' queued became ' + spawned + ' out and ' + G.queue.length + ' queued');
}`

// The AI commands, so defeat restarts without the game over screen. No wave has started while `k` is 0.
const NEXT_RUN = `
c.UI.setManual(false);
const boss = toBoss();
if (boss) {
  G.queue.length = 0;
  step();
  check(G.bossAlive, 'case 6 setup: no boss drone with the boss on the road');
  G.lives = 1;
  boss.s = G.B.L - 0.2;
  for (let i = 0; i < 150 && G.phase === 'play'; i++) step();
  if (check(G.phase === 'defeat' && boss.dead && !(boss.dying > 0), 'case 6 setup: the boss did not take the last life, phase ' + G.phase + ' lives ' + G.lives)) {
    for (let i = 0; i < 900 && G.phase !== 'play'; i++) step();
    if (check(G.phase === 'play' && G.k === 0, 'case 6 setup: no new run, phase ' + G.phase + ' wave ' + G.k)) {
      let droned = 0, steps = 0;
      for (; steps < 300 && G.phase === 'play' && G.k === 0; steps++) {
        if (G.bossAlive) droned++;
        step();
      }
      check(G.k === 1, 'case 6 setup: no first wave, phase ' + G.phase + ' wave ' + G.k);
      check(!droned, 'case 6: the boss drone played for ' + droned + ' of ' + steps + ' steps before the first wave of the new run');
    }
  }
}`

// One road monster is held in place so it can never reach the beacon; everything else is killed.
const LIMIT = `
G.lives = G.maxLives = 999;
const boss = toBoss();
if (boss) {
  const held = live().find(m => m !== boss && !m.fly && !m.def.split && !m.def.explode);
  if (check(!!held, '40 s setup: no road monster to hold') && kill(boss)) {
    const s = held.s, t0 = G.t;
    let spawnEnd = null;
    for (let i = 0; i < 4500 && G.phase === 'play'; i++) {
      held.s = s;
      held.hp = held.maxHp;
      live().filter(m => m !== held && m !== boss).forEach(hit);
      step();
      if (spawnEnd === null && !G.spawning) spawnEnd = G.t;
    }
    const fromKill = G.t - t0, fromEnd = G.t - spawnEnd;
    check(!held.dead && G.mons.includes(held), '40 s setup: the held monster is gone');
    check(G.phase === 'clear', '40 s: phase ' + G.phase + ', not clear, ' + fromKill.toFixed(1) + ' s after the kill');
    check(spawnEnd !== null && fromKill >= 40 && fromEnd >= 39.5 && fromEnd <= 41, '40 s: cleared ' + fromKill.toFixed(1) + ' s after the kill, ' + fromEnd.toFixed(1) + ' s after spawning ended');
  }
}`

const CASES: [string, string][] = [
  ['AI commands', killed(false)],
  ['player commands', killed(true)],
  ['reinforcements, AI commands', 'c.UI.setManual(false);' + REINFORCE],
  ['reinforcements, player commands', 'c.UI.setManual(true);' + REINFORCE],
  ['boss leaks', LEAK],
  ['boss not out', NOT_YET],
  ['40 s limit', LIMIT],
  ['run after the boss takes the last life', NEXT_RUN],
]

let srv: Served | undefined

async function run(body: string): Promise<string[]> {
  const page = await launchChrome({
    flags: GL.concat(['--window-size=800,600', '--force-device-scale-factor=1']),
  })
  try {
    const send = page.send
    const ev = async (e: string) => {
      const r = await send('Runtime.evaluate', { expression: e, returnByValue: true })
      if (r.result!.exceptionDetails)
        throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
      return r.result!.result.value
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.navigate', { url: srv!.url + '#seed=1&manual=1&noscale=1&k=6' })
    let ready = false
    for (let i = 0; i < 360 && !ready; i++) {
      await sleep(250)
      try {
        ready = Boolean(await ev('!!(window.__cw && __cw.G.B)'))
      } catch (e) {
        if (page.closed) throw e
      }
    }
    if (!ready) throw new Error('the game did not load in 90 s')
    return (await ev(`(() => { ${PRELUDE}\n${body}\nreturn fails; })()`)) as string[]
  } finally {
    await page.close()
  }
}

;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = []
  const results = await Promise.all(
    CASES.map(async ([name, body]) => {
      try {
        return (await run(body)).map((f) => f + ' (' + name + ')')
      } catch (e) {
        return [(e instanceof Error ? e.message : String(e)) + ' (' + name + ')']
      }
    }),
  )
  fails.push(...results.flat())
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
