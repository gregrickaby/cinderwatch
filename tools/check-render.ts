// Render check: desktop renders one game pixel per CSS pixel, touch keeps the old chunky size. Pass --shots to also save tools/shots/desk{1,0}.png.
// Usage: node tools/check-render.ts [--shots]   (prints one line: ok, or what failed)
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
interface Info {
  iw: number
  ih: number
  dw: number
  dh: number
  q: number
  dpr: number
  ms: number
}
async function run(size: string, dpr: number, hash: string, expr: string, shot?: string) {
  const port = 9300 + Math.floor(Math.random() * 500),
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-cam-'))
  const ch = spawn(
    CHROME,
    GL.concat([
      '--window-size=' + size,
      '--force-device-scale-factor=' + dpr + '',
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
    if (shot) {
      await sleep(300)
      fs.writeFileSync(
        shot,
        Buffer.from(
          (await send('Page.captureScreenshot', { format: 'png' })).result!.data,
          'base64',
        ),
      )
    }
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
const INFO = `({ iw: __cw.R.iw, ih: __cw.R.ih, dw: __cw.R.dw, dh: __cw.R.dh, q: __cw.R.quality, dpr: __cw.R.dpr, ms: __cw.bench ? __cw.bench(30) : -1 })`
const SCENE = `(() => { const c = __cw; c.UI.setManual(false); for (let i = 0; i < 1500; i++) c.tick(1 / 30, false); c.tick(1 / 30, true); return ${INFO.replace(/__cw\./g, 'c.')}; })()`
// The touch sizing formula as it stood before the desktop change.
const oldSize = (dw: number, dh: number, q: number, dpr: number): [number, number] => {
  const t = Math.max(2, dpr, Math.sqrt((dw * dh) / 690000), Math.min(dw, dh) / 620)
  let ih = Math.round((dh / t) * q)
  ih = Math.max(ih, Math.min(dh, 240))
  let iw = Math.max(8, Math.round((dw * ih) / dh))
  if (iw > 1500) {
    ih = Math.round((ih * 1500) / iw)
    iw = 1500
  }
  return [iw, ih]
}
;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = [],
    note: string[] = [],
    shots = process.argv.includes('--shots')
  const a = (await run('2560,1440', 2, 'desk=1', INFO)) as Info
  note.push('2560@2 desk1 ' + a.iw + 'x' + a.ih)
  if (!(a.iw >= 2400)) fails.push('desk=1 2560 DPR2 iw ' + a.iw)
  const m = (await run('2560,1440', 2, 'desk=0', INFO)) as Info,
    [ew, eh] = oldSize(m.dw, m.dh, m.q, m.dpr)
  note.push('2560@2 desk0 ' + m.iw + 'x' + m.ih)
  if (m.iw !== ew || m.ih !== eh)
    fails.push('desk=0 got ' + m.iw + 'x' + m.ih + ' want ' + ew + 'x' + eh)
  const b = (await run('1920,1080', 1, 'desk=1', INFO)) as Info
  note.push('1920@1 desk1 ' + b.iw + 'x' + b.ih)
  if (b.iw !== 1920) fails.push('desk=1 1920 DPR1 iw ' + b.iw)
  const b0 = (await run('1920,1080', 1, 'desk=0', INFO)) as Info,
    [fw, fh] = oldSize(b0.dw, b0.dh, b0.q, b0.dpr)
  if (b0.iw !== fw || b0.ih !== fh)
    fails.push('desk=0 1920 got ' + b0.iw + 'x' + b0.ih + ' want ' + fw + 'x' + fh)
  if (shots)
    for (const d of [1, 0]) {
      const r = (await run(
        '1920,1080',
        2,
        'desk=' + d + '&cam=0,0,1.6',
        SCENE,
        path.join(import.meta.dirname, 'shots', 'desk' + d + '.png'),
      )) as Info
      note.push('shot desk' + d + ' ' + r.iw + 'x' + r.ih + ' ' + r.ms + 'ms')
    }
  if (process.env.VERBOSE || shots) console.error(note.join('\n'))
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
