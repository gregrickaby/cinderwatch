// Opens the game in headless Chrome, runs the steps you give it, and prints console output and errors.
// Usage: node tools/cdp.ts "seed=4&ff=30" [WIDTH,HEIGHT] wait:2000 shot:name eval:<js> click:x,y ...   (shots land in tools/shots/)
// It starts its own Vite dev server. PAGE=<full address> opens that page instead and starts no server.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type CdpMessage, type CdpTarget } from './devtools.ts'
import { servePage, trackChrome, type Served } from './serve.ts'
const SP = import.meta.dirname
let srv: Served | undefined
fs.mkdirSync(path.join(SP, 'shots'), { recursive: true })
const args = process.argv.slice(2)
const hash = args.shift()
let size = '1440,900'
if (/^\d+,\d+$/.test(args[0]!)) size = args.shift()!
const port = 9300 + Math.floor(Math.random() * 500)
const prof = path.join(os.tmpdir(), 'cinderwatch-chrome-' + port)
const chrome = spawn(
  process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    '--use-angle=metal',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--force-device-scale-factor=' + (process.env.DPR || 1),
    '--window-size=' + size,
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + prof,
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
const untrack = trackChrome(chrome, prof)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  let ws: WebSocket | null = null
  for (let i = 0; i < 50 && !ws; i++) {
    await sleep(150)
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json')
      const j: CdpTarget[] = await r.json()
      const pg = j.find((t) => t.type === 'page')
      if (pg) ws = new WebSocket(pg.webSocketDebuggerUrl)
    } catch {}
  }
  await new Promise((r) => ws!.addEventListener('open', r))
  let id = 0
  const pend = new Map<number, (m: CdpMessage) => void>()
  ws!.addEventListener('message', (ev: MessageEvent) => {
    const m: CdpMessage = JSON.parse(ev.data)
    if (m.id && pend.has(m.id)) {
      pend.get(m.id)!(m)
      pend.delete(m.id)
    } else if (m.method === 'Runtime.consoleAPICalled') {
      console.log(
        '[console.%s]',
        m.params!.type,
        m
          .params!.args!.map((a) => (a.value !== undefined ? a.value : a.description))
          .join(' ')
          .slice(0, 600),
      )
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params!.exceptionDetails!
      console.log(
        '[EXCEPTION]',
        ((d.exception && d.exception.description) || d.text).slice(0, 900),
        'line',
        d.lineNumber,
      )
    } else if (m.method === 'Log.entryAdded') {
      console.log('[log.%s]', m.params!.entry!.level, m.params!.entry!.text.slice(0, 500))
    }
  })
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<CdpMessage>((r) => {
      const i = ++id
      pend.set(i, r)
      ws!.send(JSON.stringify({ id: i, method, params }))
    })
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  const [vw, vh] = size.split(',').map(Number),
    dsf = +(process.env.DPR || 1),
    mobile = !!process.env.MOBILE
  const metrics = (w: number, h: number) =>
    send('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: h,
      deviceScaleFactor: dsf,
      mobile: true,
      screenOrientation: {
        type: w > h ? 'landscapePrimary' : 'portraitPrimary',
        angle: w > h ? 90 : 0,
      },
    })
  if (mobile) {
    await metrics(vw!, vh!)
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await send('Emulation.setEmitTouchEventsForMouse', { enabled: false })
  }
  const touch = (type: string, pts: number[][]) =>
    send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map((p, i) => ({ x: p[0]!, y: p[1]!, id: i })),
    })
  const tap = async (x: number, y: number, hold = 60) => {
    await touch('touchStart', [[x, y]])
    await sleep(hold)
    await touch('touchEnd', [])
  }
  if (!process.env.PAGE) srv = await servePage()
  await send('Page.navigate', { url: process.env.PAGE || srv!.url + '#' + hash })
  let ready = false
  for (let i = 0; i < 80 && !ready; i++) {
    await sleep(250)
    const r = await send('Runtime.evaluate', {
      expression: '!!(window.__cw && __cw.G.B)',
      returnByValue: true,
    })
    ready = r.result?.result.value === true
  }
  if (!ready && !process.env.PAGE) throw new Error('the game page did not load at ' + srv!.url)
  for (const op of args) {
    const k = op.slice(0, op.indexOf(':')),
      v = op.slice(op.indexOf(':') + 1)
    if (k === 'wait') await sleep(+v)
    else if (k === 'shot') {
      const r = await send('Page.captureScreenshot', { format: 'png' })
      fs.writeFileSync(path.join(SP, 'shots', v + '.png'), Buffer.from(r.result!.data, 'base64'))
      console.log('shot', v)
    } else if (k === 'eval') {
      const r = await send('Runtime.evaluate', {
        expression: v,
        returnByValue: true,
        awaitPromise: true,
      })
      console.log(
        'eval>',
        JSON.stringify(
          r.result!.result.value !== undefined
            ? r.result!.result.value
            : r.result!.exceptionDetails
              ? r.result!.exceptionDetails!.exception!.description!
              : r.result!.result.description,
        ).slice(0, 1500),
      )
    } else if (k === 'click' || k === 'move') {
      const [x, y] = v.split(',').map(Number)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      if (k === 'click') {
        await sleep(60)
        await send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
        await send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
      }
    } else if (k === 'clickat' || k === 'moveat') {
      const r = await send('Runtime.evaluate', { expression: v, returnByValue: true })
      const [x, y] = String(r.result!.result.value).split(',').map(Number)
      console.log(k, x, y)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      if (k === 'clickat') {
        await sleep(120)
        await send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
        await send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x,
          y,
          button: 'left',
          clickCount: 1,
        })
      }
    } else if (k === 'tap') {
      const [x, y, hold] = v.split(',').map(Number)
      await tap(x!, y!, hold || 60)
    } else if (k === 'tapat') {
      const r = await send('Runtime.evaluate', { expression: v, returnByValue: true })
      const [x, y] = String(r.result!.result.value).split(',').map(Number)
      console.log(k, x, y)
      await tap(x!, y!)
    } else if (k === 'drag') {
      const [x1, y1, x2, y2] = v.split(',').map(Number)
      await touch('touchStart', [[x1!, y1!]])
      for (let i = 1; i <= 8; i++) {
        await sleep(16)
        await touch('touchMove', [[x1! + ((x2! - x1!) * i) / 8, y1! + ((y2! - y1!) * i) / 8]])
      }
      await touch('touchEnd', [])
    } else if (k === 'pinch') {
      const [cx, cy, d0, d1] = v.split(',').map(Number)
      await touch('touchStart', [
        [cx! - d0!, cy!],
        [cx! + d0!, cy!],
      ])
      for (let i = 1; i <= 8; i++) {
        await sleep(16)
        const d = d0! + ((d1! - d0!) * i) / 8
        await touch('touchMove', [
          [cx! - d, cy!],
          [cx! + d, cy!],
        ])
      }
      await touch('touchEnd', [])
    } else if (k === 'safe') {
      const [top, left, bottom, right] = v.split(',').map(Number)
      const r = await send('Emulation.setSafeAreaInsetsOverride', {
        insets: { top, left, bottom, right },
      })
      if (r.error) console.log('safe: ' + r.error.message)
    } else if (k === 'pagezoom') {
      const r = await send('Emulation.setPageScaleFactor', { pageScaleFactor: +v })
      if (r.error) console.log('pagezoom: ' + r.error.message)
    } else if (k === 'bpinch') {
      const [x, y, f] = v.split(',').map(Number)
      const r = await send('Input.synthesizePinchGesture', {
        x,
        y,
        scaleFactor: f,
        relativeSpeed: 800,
        gestureSourceType: 'touch',
      })
      if (r.error) console.log('bpinch: ' + r.error.message)
    } else if (k === 'bdouble') {
      const [x, y] = v.split(',').map(Number)
      const r = await send('Input.synthesizeTapGesture', {
        x,
        y,
        tapCount: 2,
        duration: 40,
        gestureSourceType: 'touch',
      })
      if (r.error) console.log('bdouble: ' + r.error.message)
    } else if (k === 'rotate') {
      const [w, h] = v.split(',').map(Number)
      await metrics(w!, h!)
    } else if (k === 'key') {
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: v,
        text: v.length === 1 ? v : undefined,
      })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: v })
    }
  }
  ws!.close()
  chrome.kill()
  await sleep(200)
  try {
    fs.rmSync(prof, { recursive: true, force: true })
  } catch {}
  untrack()
  await srv?.close()
  process.exit(0)
})().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e)
  await srv?.close()
  process.exit(1)
})
