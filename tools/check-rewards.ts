// Reward check, with no screens: a cleared battlefield takes a reward, each reward changes the value it names, a new run has none, and runs repeat.
// Usage: node tools/check-rewards.ts   (prints ok, or one line per failure)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import { readFileSync } from 'node:fs'
import { launchChrome } from './chrome.ts'
import { servePage, type Served } from './serve.ts'
import type * as Rewards from '../src/rewards.ts'
let srv: Served | undefined
// Read from the source text: importing src/rewards.ts loads code that needs a browser.
const source = readFileSync(new URL('../src/rewards.ts', import.meta.url), 'utf8')
const block = /export const AMOUNT[^{]*\{([^}]*)\}/.exec(source)![1]!
const AMOUNT = Object.fromEntries(
  Array.from(block.matchAll(/(\w+): ([\d.]+)/g), (m) => [m[1]!, +m[2]!]),
) as typeof Rewards.AMOUNT
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Helpers that run in the page. `until` steps the game, and `clear` ends the battlefield and waits for the next.
const HELPERS = `const c = __cw, G = c.G, fails = [];
  const want = (name, got, exp) => { if (!(Math.abs(got - exp) < 1e-6)) fails.push(name + ' was ' + got + ' not ' + exp); };
  const until = (done, max) => { for (let i = 0; i < max && !done(); i++) c.step(1 / 30); if (!done()) throw new Error('the game did not get there: ' + G.phase + ' ' + G.phaseT + ' level ' + G.level + ' t ' + G.t); };
  const clear = () => { c.setPhase('clear'); const offer = G.offer.slice(); until(() => G.phase !== 'clear', 200); until(() => G.phase === 'play', 900); return offer; };
  const total = () => Object.values(G.rewards).reduce((a, b) => a + b, 0);`

const AI_PICKS = `(() => { ${HELPERS} c.UI.setManual(true);
  if (total() !== 0) fails.push('a first run had rewards');
  for (let i = 0; i < 2; i++) { const before = { ...G.rewards }, offer = clear(), got = Object.keys(before).filter(k => G.rewards[k] !== before[k]);
    want('offer size', new Set(offer).size, 3); want('level', G.level, i + 1); want('rewards owned', total(), i + 1);
    if (!offer.includes(got[0])) fails.push('took ' + got[0] + ', offered ' + offer.join(' ')); }
  return fails; })()`

const NAMED = `(() => { ${HELPERS} c.UI.setManual(true);
  for (let i = 1; i <= 2; i++) { clear(); want('named damage count', G.rewards.damage, i); want('named total', total(), i); }
  return fails; })()`

// Each value is read with no rewards and again with two of one.
const VALUES = `(() => { ${HELPERS} c.UI.setManual(true); G.rewardMode = 'none';
  const zero = { ...G.rewards }, own = key => { G.rewards = key ? { ...zero, [key]: 2 } : { ...zero }; };
  const settle = () => { for (let k = 0; k < 90; k++) c.step(1 / 30); };
  const build = (kind, i) => { G.gold = 1e5; const t = c.buildTower(G.B.pads[i], kind, false), paid = 1e5 - G.gold; settle(); return [t, paid]; };
  const round5 = x => Math.max(5, Math.round(x / 5) * 5);
  const base = c.TOWER.archer.cost[0];
  own('towerCost'); const [a, paid] = build('archer', 0); want('build price', paid, round5(base * ${(1 - AMOUNT.towerCost) ** 2})); want('spent', a.spent, paid);
  own(); const up = c.upgradeCost(a); own('upgradeCost'); want('upgrade price', c.upgradeCost(a), round5(up * ${(1 - AMOUNT.upgradeCost) ** 2}));
  own(); const range = a.range; own('range'); want('tower range', a.range, range * ${1 + AMOUNT.range * 2});
  const dealt = () => { const m = c.spawnMonster('skel', { hpMul: 1000 }), hp = m.hp; c.hitMonster(m, 10, 'bolt', 0, 0, a); m.dead = true; return hp - m.hp; };
  own(); want('damage without the reward', dealt(), 10); own('damage'); want('damage dealt', dealt(), ${10 * (1 + AMOUNT.damage * 2)});
  own(); c.sellTower(a);
  // A spire's charge grows by the frame time over its cooldown.
  const [s] = build('spire', 1);
  const charge = () => { for (const m of G.mons) m.dead = true; c.spawnMonster('skel', { hpMul: 1e6, s: s.pad.s }); c.step(1 / 30); s.charge = 0; c.step(1 / 30); return s.charge; };
  const slow = charge(); if (!(slow > 0)) fails.push('the spire did not charge'); own('speed'); want('charge per frame', charge(), slow * ${1 + AMOUNT.speed * 2});
  const battle = key => { own(key); clear(); return { gold: G.gold, lives: G.lives, max: G.maxLives, bounty: G.bountyMul }; };
  const gold = () => 300 + 80 * G.level, bounty = () => 1 + 0.15 * G.level;
  let b = battle(); want('gold without rewards', b.gold, gold()); want('lives without rewards', b.lives, 20); want('bounty without rewards', b.bounty, bounty());
  b = battle('startGold'); want('starting gold', b.gold, gold() + ${AMOUNT.startGold * 2});
  b = battle('startLives'); want('starting lives', b.lives, ${20 + AMOUNT.startLives * 2}); want('most lives', b.max, ${20 + AMOUNT.startLives * 2});
  b = battle('bounty'); want('bounty', b.bounty, bounty() * ${1 + AMOUNT.bounty * 2});
  return fails; })()`

const DEFEAT = `(() => { ${HELPERS} c.UI.setManual(true);
  clear(); G.rewards = { ...G.rewards, startLives: 2 }; clear();
  c.UI.setManual(false); c.setPhase('defeat'); until(() => G.phase === 'rise', 900); until(() => G.phase === 'play', 900);
  want('level after defeat', G.level, 0); want('rewards after defeat', total(), 0); want('lives after defeat', G.lives, 20); want('offer after defeat', G.offer.length, 0);
  return fails; })()`

const PLAY = `(() => { const c = __cw, G = c.G; c.UI.setManual(false);
  for (let i = 0; i < 60000 && G.level < 3 && G.phase !== 'defeat'; i++) c.step(1 / 30);
  return { level: G.level, phase: G.phase, gold: G.gold, lives: G.lives, slain: G.slain, t: G.t, rewards: G.rewards }; })()`

async function run<T>(mode: string, body: string): Promise<T> {
  const page = await launchChrome({ flags: GL.concat(['--window-size=640,400']) })
  try {
    const send = page.send
    const ev = async (e: string) => {
      const r = await send('Runtime.evaluate', {
        expression: e,
        returnByValue: true,
        awaitPromise: true,
      })
      if (r.result!.exceptionDetails)
        throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
      return r.result!.result.value
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.navigate', {
      url: srv!.url + '#seed=2&manual=1&noscale=1&rewards=' + mode,
    })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch (e) {
        if (page.closed) throw e
      }
    }
    return (await ev(body)) as T
  } finally {
    await page.close()
  }
}

;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = []
  for (const [name, mode, body] of [
    ['ai', 'ai', AI_PICKS],
    ['named', 'damage', NAMED],
    ['values', 'ai', VALUES],
    ['defeat', 'ai', DEFEAT],
  ] as const)
    fails.push(
      ...(await run<string[]>(mode, body).catch((e: Error) => [e.message])).map(
        (f) => name + ': ' + f,
      ),
    )
  for (const mode of ['ai', 'random']) {
    const first = await run<{ level: number }>(mode, PLAY),
      second = await run<{ level: number }>(mode, PLAY),
      a = JSON.stringify(first),
      b = JSON.stringify(second)
    if (first.level < 2) fails.push('repeat ' + mode + ': only reached ' + a)
    if (a !== b) fails.push('repeat ' + mode + ': ' + a + ' then ' + b)
  }
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
