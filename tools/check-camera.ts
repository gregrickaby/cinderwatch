// Camera check: on desktop the camera holds still during play; on touch it moves; every pad and the cave fit on screen at common window sizes.
// Usage: node tools/check-camera.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type CdpMessage, type CdpTarget } from './devtools.ts'
import { servePage, trackChrome, type Served } from './serve.ts'
let srv: Served | undefined
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
// Steps 30 s of play and returns how far the camera matrices drifted after a 10 s settle.
const MOTION = `(() => { const c = __cw, G = c.G, R = c.R; c.UI.setManual(false); let drift = 0, ref = null, mons = 0, boss = false;
  for (let i = 0; i < 900; i++) { c.tick(1 / 30, false); if (i < 300) continue; const m = R.cam.matrixWorld.elements.concat(R.cam.projectionMatrix.elements); if (!ref) ref = m; else for (let j = 0; j < 32; j++) drift = Math.max(drift, Math.abs(m[j] - ref[j])); mons = Math.max(mons, G.mons.filter(x => !x.dead).length); boss = boss || G.mons.some(x => x.def.boss && !x.dead); }
  return { drift, mons, boss, phase: G.phase }; })()`
const FIT = `(() => { const c = __cw, G = c.G, R = c.R, B = G.B; c.tick(1 / 30, false); const v = new (R.cam.position.constructor)(), bad = [];
  const chk = (n, x, z) => { v.set(x, B.heightAt ? B.heightAt(x, z) : 0, z).project(R.cam); if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) bad.push(n + ' ndc ' + v.x.toFixed(2) + ',' + v.y.toFixed(2)); };
  B.pads.forEach((p, i) => chk('pad' + i, p.x, p.z)); chk('cave', B.cave.x, B.cave.z); return { bad, biome: B.bio && B.bio.key, sig: B.pads.map(p => p.x.toFixed(2) + ',' + p.z.toFixed(2)).join(' ') + ' ' + B.cave.x.toFixed(2) + ',' + B.cave.z.toFixed(2) }; })()`
interface Motion {
  drift: number
  mons: number
  boss: boolean
}
interface Fit {
  bad: string[]
  biome?: string
  sig: string
}
async function run(size: string, hash: string, expr: string) {
  const port = 9300 + Math.floor(Math.random() * 500),
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-cam-'))
  const ch = spawn(
    CHROME,
    GL.concat([
      '--window-size=' + size,
      '--force-device-scale-factor=1',
      '--remote-debugging-port=' + port,
      '--user-data-dir=' + prof,
      '--mute-audio',
      'about:blank',
    ]),
    { stdio: 'ignore' },
  )
  const untrack = trackChrome(ch, prof)
  try {
    let ws: WebSocket | null = null
    for (let i = 0; i < 80 && !ws; i++) {
      await sleep(150)
      try {
        const j: CdpTarget[] = await (await fetch('http://127.0.0.1:' + port + '/json')).json()
        const pg = j.find((t) => t.type === 'page')
        if (pg) ws = new WebSocket(pg.webSocketDebuggerUrl)
      } catch {}
    }
    if (!ws) throw new Error('could not start Chrome at ' + CHROME + ' (set CHROME)')
    await new Promise((r) => ws!.addEventListener('open', r))
    let id = 0
    const pend = new Map<number, (m: CdpMessage) => void>()
    ws!.addEventListener('message', (ev: MessageEvent) => {
      const m: CdpMessage = JSON.parse(ev.data)
      if (m.id && pend.has(m.id)) {
        pend.get(m.id)!(m)
        pend.delete(m.id)
      }
    })
    const send = (method: string, params: Record<string, unknown> = {}) =>
      new Promise<CdpMessage>((r) => {
        const i = ++id
        pend.set(i, r)
        ws!.send(JSON.stringify({ id: i, method, params }))
      })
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
    await send('Page.navigate', { url: srv!.url + '#seed=1&manual=1&noscale=1&' + hash })
    for (let i = 0; i < 80; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch {}
    }
    const out = await ev(expr)
    ws.close()
    return out
  } finally {
    ch.kill()
    await sleep(200)
    try {
      fs.rmSync(prof, { recursive: true, force: true })
    } catch {}
    untrack()
  }
}
;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = []
  for (const k of ['k=6', 'level=2&k=6']) {
    const a = (await run('1440,900', 'desk=1&' + k, MOTION)) as Motion
    if (a.drift > 1e-4)
      fails.push('desktop camera moved by ' + a.drift.toExponential(2) + ' (' + k + ')')
    if (!a.mons) fails.push('no monsters walked (' + k + ')')
    if (!a.boss) fails.push('no boss during the measured window (' + k + ')')
  }
  const t = (await run('1440,900', 'desk=0&k=6', MOTION)) as Motion
  if (!(t.drift > 1e-2)) fails.push('touch camera did not move (drift ' + t.drift + ')')
  const seen = new Set<string>(),
    biomes = new Set<string | undefined>()
  for (const s of ['1440,900', '1920,1080', '1920,1200', '2560,1080'])
    for (let l = 0; l < 10; l++) {
      const r = (await run(
        s,
        'desk=1&seed=' + (l + 1) + '&board=' + l + '&biome=' + (l % 5),
        FIT,
      )) as Fit
      seen.add(r.sig)
      biomes.add(r.biome)
      if (r.bad.length) fails.push(s + ' board ' + l + ': ' + r.bad.join('; '))
    }
  if (seen.size !== 10 || biomes.size !== 5 || biomes.has(undefined))
    fails.push('boards did not vary: ' + seen.size + ' layouts, ' + biomes.size + ' biomes')
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
