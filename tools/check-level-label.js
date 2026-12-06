// Level label check: towers show N/4 badges in the world, and the tower menu draws "Lv N/4".
// Usage: node tools/check-level-label.js   (prints one line: ok, or what failed)
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const FILE = path.resolve(process.env.FILE || path.join(path.dirname(__dirname), 'index.html'));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const GL = process.platform === 'darwin' ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BODY = `(() => { const c = __cw, G = c.G, UI = c.UI, out = { phase: null, badges: [], menu: {}, w: UI.ctx.canvas.width, h: UI.ctx.canvas.height };
  UI.setManual(true); G.B.pads.forEach(p => { if (p.tower) p.tower.sell(); }); G.towers.length = 0; c.build(0, 'archer', 2); c.build(1, 'archer', 0); c.tick(1 / 30, false); out.phase = G.phase;
  out.badges = (UI.badges || []).map(x => ({ idx: x.idx, lvl: x.lvl, x: x.x, y: x.y }));
  const orig = c.PX.text, oicon = c.PX.icon, seen = [], pos = {}; c.PX.text = function (ctx, str, x) { seen.push(String(str)); if (/^Lv /.test(str)) pos.lvEnd = x; return orig.apply(this, arguments); };
  c.PX.icon = function (ctx, name, x) { if (/^star/.test(name) && pos.star0 === undefined) pos.star0 = x; return oicon.apply(this, arguments); };
  for (const [name, i] of [['lvl3', 0], ['lvl1', 1]]) { seen.length = 0; delete pos.lvEnd; delete pos.star0; const pad = G.B.pads[i]; UI.menu = { pad, tower: pad.tower, t: 1, focus: 0, sel: null, psel: null, sellArm: false }; c.tick(1 / 30, false); out.menu[name] = seen.slice(); out.menu[name + 'Gap'] = pos.star0 - pos.lvEnd; out.menu[name + 'Badge'] = UI.badges.some(b => b.idx === pad.tower.idx); }
  UI.menu = null; c.PX.text = orig; c.PX.icon = oicon; const t0 = G.B.pads[0].tower; t0.state = 'upgrade'; UI.draw(); out.upgBadge = UI.badges.some(b => b.idx === t0.idx); t0.state = 'active'; return out; })()`;
async function run(hash, size) {
  const port = 9300 + Math.floor(Math.random() * 500), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-lvl-'));
  const ch = spawn(CHROME, GL.concat(['--window-size=' + size, '--force-device-scale-factor=1', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--mute-audio', 'about:blank']), { stdio: 'ignore' });
  try {
    let ws = null; for (let i = 0; i < 80 && !ws; i++) { await sleep(150); try { const j = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); const pg = j.find(t => t.type === 'page'); if (pg) ws = new WebSocket(pg.webSocketDebuggerUrl); } catch (e) { } }
    if (!ws) throw new Error('could not start Chrome at ' + CHROME + ' (set CHROME)');
    await new Promise(r => ws.addEventListener('open', r));
    let id = 0; const pend = new Map();
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
    const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description.slice(0, 300)); return r.result.result.value; };
    await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: 'file://' + FILE + '#seed=1&manual=1&noscale=1&' + hash });
    for (let i = 0; i < 80; i++) { await sleep(250); try { if (await ev('!!(window.__cw && __cw.G.B)')) break; } catch (e) { } }
    const out = await ev(BODY); ws.close(); return out;
  } finally { ch.kill(); await sleep(200); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { } }
}
(async () => {
  const fails = [];
  for (const [hash, size] of [['desk=1&k=6', '1440,900'], ['desk=0&k=6', '390,844']]) {
    const r = await run(hash, size), tag = ' (' + hash + ')';
    if (r.phase !== 'play') { fails.push('phase was ' + r.phase + tag); continue; }
    for (const [idx, lvl] of [[0, 2], [1, 0]]) {
      const b = r.badges.find(x => x.idx === idx);
      if (!b) { fails.push('no badge for tower ' + idx + tag); continue; }
      if (b.lvl !== lvl) fails.push('badge ' + idx + ' lvl ' + b.lvl + ' not ' + lvl + tag);
      if (!(b.x >= 0 && b.x <= r.w && b.y >= 0 && b.y <= r.h)) fails.push('badge ' + idx + ' off screen ' + b.x + ',' + b.y + tag);
    }
    if (!r.menu.lvl3.includes('Lv 3/4')) fails.push('path menu lacks "Lv 3/4"' + tag);
    if (!r.menu.lvl1.includes('Lv 1/4')) fails.push('upgrade menu lacks "Lv 1/4"' + tag);
    for (const m of ['lvl3', 'lvl1']) { if (!(r.menu[m + 'Gap'] > 0)) fails.push(m + ' menu label overlaps stars (gap ' + r.menu[m + 'Gap'] + ')' + tag); if (r.menu[m + 'Badge']) fails.push(m + ' menu tower still has a badge' + tag); }
    if (r.upgBadge) fails.push('badge shown while upgrading' + tag);
  }
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok'); if (fails.length) process.exitCode = 1;
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
