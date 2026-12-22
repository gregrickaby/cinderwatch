// Chrome launcher shared by the browser scripts in tools/.
// launchChrome() starts headless Chrome on a port Chrome picks itself (read from DevToolsActivePort), so two scripts never meet on one port.
// Every DevTools command settles when it gets its reply, or rejects when the socket closes, errors or Chrome exits. A live but stuck Chrome still blocks; npm run qa stops such a check after 5 minutes.
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type CdpMessage, type CdpTarget } from './devtools.ts'
import { trackChrome } from './serve.ts'

const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const START_MS = 15000
const OPEN = 1

export interface Socket extends EventTarget {
  readyState: number
  send(data: string): void
  close(): void
}

export interface Connection {
  send(method: string, params?: Record<string, unknown>): Promise<CdpMessage>
  readonly closed: boolean
  fail(reason: Error): void
}

export interface Page {
  send: Connection['send']
  readonly closed: boolean
  close(): Promise<void>
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Reads the port from DevToolsActivePort. A line that has no newline yet may be half written, so it gives null. */
export function parsePort(text: string): number | null {
  const nl = text.indexOf('\n')
  if (nl < 0) return null
  const line = text.slice(0, nl)
  if (!/^\d+$/.test(line)) return null
  const port = Number(line)
  return port > 0 && port < 65536 ? port : null
}

/** Wraps an open DevTools socket. WebSocket.send on a closed socket drops the message without an error, so send() rejects instead. */
export function connect(ws: Socket, onEvent?: (m: CdpMessage) => void): Connection {
  let id = 0
  let dead = false
  const pend = new Map<number, { resolve: (m: CdpMessage) => void; reject: (e: Error) => void }>()
  const fail = (reason: Error) => {
    dead = true
    const waiting = [...pend.values()]
    pend.clear()
    for (const w of waiting) w.reject(reason)
  }
  ws.addEventListener('message', (ev) => {
    let m: CdpMessage
    try {
      m = JSON.parse(String((ev as MessageEvent).data))
    } catch {
      return
    }
    if (m.id === undefined) return void onEvent?.(m)
    const w = pend.get(m.id)
    if (!w) return
    pend.delete(m.id)
    w.resolve(m)
  })
  ws.addEventListener('close', () => fail(new Error('Chrome closed while a command was waiting')))
  ws.addEventListener('error', () => fail(new Error('Chrome connection failed')))
  return {
    get closed() {
      return dead || ws.readyState !== OPEN
    },
    fail,
    send(method, params = {}) {
      if (dead || ws.readyState !== OPEN) return Promise.reject(new Error('Chrome is closed'))
      return new Promise<CdpMessage>((resolve, reject) => {
        const i = ++id
        pend.set(i, { resolve, reject })
        try {
          ws.send(JSON.stringify({ id: i, method, params }))
        } catch (e) {
          pend.delete(i)
          reject(e instanceof Error ? e : new Error(String(e)))
        }
      })
    },
  }
}

export const chromePath = () => process.env.CHROME || MAC_CHROME

export async function launchChrome(opts: {
  flags: string[]
  chrome?: string
  onEvent?: (m: CdpMessage) => void
}): Promise<Page> {
  const chrome = opts.chrome || chromePath()
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-'))
  const proc: ChildProcess = spawn(
    chrome,
    [
      ...opts.flags,
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--mute-audio',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  const untrack = trackChrome(proc, profile)
  let gone: Error | null = null
  let exited = false
  proc.on('error', (e) => {
    exited = true
    gone ??= e
  })
  proc.on('exit', (code, signal) => {
    exited = true
    gone ??= new Error('Chrome exited with ' + (signal ? 'signal ' + signal : 'code ' + code))
  })
  let conn: Connection | undefined
  let ws: WebSocket | undefined
  const stopChrome = async () => {
    try {
      ws?.close()
    } catch {}
    if (!exited) {
      const done = new Promise<void>((r) => proc.once('exit', () => r()))
      let timer: ReturnType<typeof setTimeout> | undefined
      const limit = new Promise<void>((r) => (timer = setTimeout(r, 2000)))
      proc.kill()
      await Promise.race([done, limit])
      clearTimeout(timer)
    }
    untrack()
  }
  const deadline = Date.now() + START_MS
  const left = () => Math.max(1, deadline - Date.now())
  try {
    let port: number | null = null
    while (port === null) {
      if (gone) throw gone
      if (Date.now() > deadline) throw new Error('timed out')
      try {
        port = parsePort(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8'))
      } catch {}
      if (port === null) await sleep(50)
    }
    let url: string | undefined
    while (!url) {
      if (gone) throw gone
      if (Date.now() > deadline) throw new Error('timed out')
      try {
        const res = await fetch('http://127.0.0.1:' + port + '/json', {
          signal: AbortSignal.timeout(left()),
        })
        const targets: CdpTarget[] = await res.json()
        url = targets.find((t) => t.type === 'page')?.webSocketDebuggerUrl
      } catch {}
      if (!url) await sleep(50)
    }
    if (gone) throw gone
    const sock = new WebSocket(url)
    ws = sock
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out')), left())
      const stop = () => {
        clearTimeout(timer)
        proc.off('exit', onExit)
      }
      const onExit = () => {
        stop()
        reject(gone ?? new Error('Chrome exited'))
      }
      proc.once('exit', onExit)
      if (exited) return onExit()
      sock.addEventListener(
        'open',
        () => {
          stop()
          resolve()
        },
        { once: true },
      )
      for (const t of ['close', 'error'])
        sock.addEventListener(
          t,
          () => {
            stop()
            reject(new Error('socket ' + t))
          },
          { once: true },
        )
    })
    if (gone) throw gone
    conn = connect(sock, opts.onEvent)
  } catch (e) {
    await stopChrome()
    const why = e instanceof Error ? e.message : String(e)
    throw new Error('could not start Chrome at ' + chrome + ' (set CHROME): ' + why, { cause: e })
  }
  const c = conn
  proc.on('exit', () => {
    c.fail(new Error('Chrome exited while a command was waiting'))
    try {
      ws?.close()
    } catch {}
  })
  let closing: Promise<void> | undefined
  return {
    send: c.send,
    get closed() {
      return c.closed
    },
    close() {
      return (closing ??= stopChrome())
    },
  }
}
