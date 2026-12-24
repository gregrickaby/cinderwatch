// Jam check: from battlefield 3 a sapper or gargoyle warns, then jams one tower for a few seconds, and killing it in time stops that.
// Usage: node tools/check-jam.ts   (prints ok, or one line per failure)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import { launchChrome } from './chrome.ts'
import { servePage, type Served } from './serve.ts'
import { JAM } from '../src/jam.ts'
let srv: Served | undefined
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Helpers that run in the page. Waves are held off, and `run` keeps each held monster healthy and in place.
const HELPERS = `const c = __cw, G = c.G, J = G.jam, fails = [], held = [];
  const ok = (name, got) => { if (!got) fails.push(name); };
  c.UI.setManual(true);
  const quiet = () => { G.spawning = G.bossWave = false; G.queue.length = 0; G.nextIn = 1e9; };
  let shots = 0;
  const frame = () => {
    quiet();
    for (const h of held) if (!h.m.dead) { h.m.hp = h.m.maxHp; if (h.m.fly) { h.m.x = h.t.x + 1; h.m.z = h.t.z; h.m.s = h.t.pad.s; } }
    G.arrows.length = 0; G.shells.length = 0;
    c.step(1 / 30);
    shots += G.arrows.length + G.shells.length;
  };
  const run = seconds => { for (let i = 0; i < Math.round(seconds * 30); i++) frame(); };
  const until = (name, done, seconds) => { for (let i = 0; i < seconds * 30 && !done(); i++) frame(); ok(name, done()); };
  // A sapper walks on the tower's side of the road, since the middle is just out of its reach.
  const gap = (pad, lat) => { const m = c.spawnMonster('skel', { s: pad.s, lat }), d = Math.hypot(m.x - pad.x, m.z - pad.z); m.dead = true; return d; };
  const side = pad => gap(pad, 0.6) < gap(pad, -0.6) ? 0.6 : -0.6;
  const spawn = (type, t) => {
    const m = c.spawnMonster(type, { hpMul: 1e6, s: t.pad.s, lat: side(t.pad) * (type === 'skel' ? -1 : 1), spdMul: 1e-9 });
    held.push({ m, t });
    return m;
  };
  quiet();
  const pads = G.B.pads.map((_, i) => i);
  const build = (i, kind = 'archer') => { quiet(); c.build(pads[i], kind, 0); return G.B.pads[pads[i]].tower; };
  const ring = () => !!(c.UI.jamMesh && c.UI.jamMesh.visible);
  const jamTips = () => c.UI.tips.concat(c.UI.tip || []).filter(t => t.jam).map(t => t.type).join();
  const empty = () => !J.target && !J.source && !J.jammed && !J.last && !J.warn && !J.time;`

const page = (body: string) => `(() => { ${HELPERS} ${body}; return fails; })()`

/** A warning, a jam with no shots, then a recovery. */
const lands = (type: string) =>
  page(`const t = build(0), bait = spawn('skel', t);
  shots = 0; run(4); ok('the tower did not shoot before the jam', shots > 0);
  const m = spawn('${type}', t);
  // A walker is in sight from its second step.
  frame(); frame();
  ok('no warning on the tower', J.target === t && J.source === m);
  ok('the ring is hidden during the warning', ring());
  ok('no jam tip for the ${type}', jamTips() === '${type}');
  run(${JAM.warn} - 0.2); ok('the jam landed early', !J.jammed && !(t.stun > 0));
  until('the jam never landed', () => J.jammed === t, 0.5);
  ok('the jammed tower has no stun', t.stun > 0); ok('no ember marker', t.jam === true);
  ok('the ring stayed after the warning', !ring());
  ok('the ${type} ' + (m.dead ? 'died' : 'lived') + ' after the jam landed', m.dead === ${type === 'bomber'});
  shots = 0; run(${JAM.time} - 0.2); ok('a jammed tower shot ' + shots + ' times', shots === 0);
  run(0.5); ok('the tower stayed jammed', !J.jammed && !(t.stun > 0) && !t.jam);
  shots = 0; run(4); ok('the tower did not shoot again', shots > 0)`)

/** Killed in time, the monster jams nothing and the next one may try. */
const killed = (type: string) =>
  page(`const t = build(0), bait = spawn('skel', t), m = spawn('${type}', t);
  run(${JAM.warn} / 2); ok('no warning', J.target === t);
  c.hitMonster(m, 1e12, 'bolt', 0, 0, null); ok('the ${type} did not die', m.dead);
  run(0.1); ok('the warning or ring outlived the ${type}', !J.target && !ring());
  shots = 0; run(4); ok('the tower was jammed anyway', !(t.stun > 0) && !J.jammed && !t.jam); ok('the tower stopped shooting', shots > 0);
  spawn('${type}', t); frame(); frame(); ok('the next ${type} could not warn', J.target === t)`)

const EARLY = page(`const t = build(0);
  for (const type of ['bomber', 'gargoyle']) {
    const m = spawn(type, t); run(${JAM.warn + 1});
    ok(type + ' warned before battlefield 3', !J.target && !J.jammed && !ring() && !(t.stun > 0) && !m.jamTried);
  }
  ok('a jam tip showed before battlefield 3', jamTips() === '')`)

const ONE =
  page(`const a = build(0), b = build(pads.findIndex(i => Math.hypot(G.B.pads[i].x - a.x, G.B.pads[i].z - a.z) > 7));
  const first = spawn('gargoyle', a), second = spawn('gargoyle', b);
  frame(); ok('the first gargoyle did not warn', J.target === a && J.source === first);
  run(${JAM.warn} / 2); ok('the second warned during a warning', J.target === a && !second.jamTried);
  until('the jam never landed', () => J.jammed === a, ${JAM.warn});
  run(${JAM.time} / 2); ok('the second warned during a jam', !J.target && !second.jamTried && !(b.stun > 0));
  until('the second never warned', () => J.target === b, ${JAM.time})`)

const GUARD = page(`const t = build(0, 'guard');
  for (const type of ['bomber', 'gargoyle']) {
    const m = spawn(type, t); frame(); frame();
    ok(type + ' targeted a guard tower', !J.target && !m.jamTried);
  }`)

const SOLD = page(`const t = build(0), m = spawn('gargoyle', t);
  run(${JAM.warn} / 2); ok('no warning', J.target === t);
  c.sellTower(t); ok('the sold tower is still targeted', !J.target && !J.source);
  run(${JAM.warn}); ok('the sold tower was jammed', !J.jammed && !J.last && !ring())`)

const OVER = page(`const t = build(0);
  const m = spawn('bomber', t); frame(); frame(); ok('no warning before the defeat', J.target === t);
  c.setPhase('defeat'); frame(); ok('the warning or ring outlived the defeat', !J.target && !ring());
  run(${JAM.warn}); ok('the warning landed after the defeat', !J.jammed && !(t.stun > 0) && !m.dead);
  const late = spawn('gargoyle', t); frame();
  ok('a warning started after the defeat', !J.target && !late.jamTried)`)

/** A Jotun's stomp on a jammed tower keeps the longer time, and its color. */
const STOMP = page(`const t = build(0); spawn('gargoyle', t);
  until('the jam never landed', () => J.jammed === t, ${JAM.warn} + 1);
  const jotun = spawn('jotun', t); frame(); frame();
  jotun.stT = 0; frame();
  ok('an early stomp cut the jam short: ' + t.stun, t.stun > 2); ok('an early stomp took the ember marker', t.jam === true);
  until('the jam never ran low', () => t.stun < 1, ${JAM.time});
  jotun.stT = 0; frame();
  ok('a late stomp did not set its own time: ' + t.stun, Math.abs(t.stun - 1.8) < 1e-9); ok('a late stomp kept the ember marker', t.jam === false)`)

const UPGRADE = page(`const t = build(0), bait = spawn('skel', t); spawn('gargoyle', t);
  until('the jam never landed', () => J.jammed === t, ${JAM.warn} + 1);
  G.gold = 1e5; c.upgradeTower(t, false); ok('the jammed tower did not upgrade', t.state === 'upgrade');
  until('the upgrade never finished', () => t.state === 'active', 6);
  run(${JAM.time}); ok('the upgraded tower kept the jam', !(t.stun > 0) && !t.jam && !J.jammed);
  shots = 0; run(4); ok('the upgraded tower did not shoot', shots > 0)`)

const NEXT =
  page(`const t = build(0), far = build(pads.findIndex(i => Math.hypot(G.B.pads[i].x - t.x, G.B.pads[i].z - t.z) > 7));
  spawn('gargoyle', t); until('the jam never landed', () => J.jammed === t, ${JAM.warn} + 1);
  run(${JAM.time}); spawn('gargoyle', far); frame(); ok('no second warning', J.target === far && J.last === t);
  c.setPhase('clear');
  until('the next battlefield never came', () => G.phase === 'play' && G.level === 3, 40);
  ok('the new battlefield started with a jam', G.level === 3 && G.jam === J && empty() && !ring())`)

async function run(body: string, level: number): Promise<string[]> {
  const chrome = await launchChrome({ flags: GL.concat(['--window-size=640,400']) })
  try {
    const send = chrome.send
    const ev = async (e: string) => {
      const r = await send('Runtime.evaluate', { expression: e, returnByValue: true })
      if (r.result!.exceptionDetails)
        throw new Error(r.result!.exceptionDetails!.exception!.description!.slice(0, 300))
      return r.result!.result.value
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.navigate', {
      url: srv!.url + '#seed=2&manual=1&noscale=1&rewards=none&level=' + level,
    })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch (e) {
        if (chrome.closed) throw e
      }
    }
    return (await ev(body)) as string[]
  } finally {
    await chrome.close()
  }
}

;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = []
  for (const [name, body, level = JAM.level] of [
    ['sapper', lands('bomber')],
    ['gargoyle', lands('gargoyle')],
    ['sapper killed', killed('bomber')],
    ['gargoyle killed', killed('gargoyle')],
    ['battlefield 1', EARLY, 0],
    ['battlefield 2', EARLY, JAM.level - 1],
    ['one at a time', ONE],
    ['guard', GUARD],
    ['sold', SOLD],
    ['defeat', OVER],
    ['stomp', STOMP],
    ['upgrade', UPGRADE],
    ['next battlefield', NEXT],
  ] as [string, string, number?][])
    fails.push(
      ...(await run(body, level).catch((e: Error) => [e.message])).map((f) => name + ': ' + f),
    )
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
