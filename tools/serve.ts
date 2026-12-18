// Page server and Chrome cleanup shared by the browser scripts in tools/.
// servePage() gives a script the game page to load: FILE (a built page, only for scripts that accept it), then URL (an address that is already up),
// else a Vite dev server on a free local port that serves the repo root. Nothing from Vite is printed.
// trackChrome() kills a script's Chrome and removes its profile on a signal or exit, so an interrupted run leaves nothing behind.
import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { AddressInfo } from 'node:net'

const ROOT = path.dirname(import.meta.dirname)

export interface Served {
  /** The page address; a dev server address ends in `/`. Append `#seed=...` to it. */
  url: string
  close: () => Promise<void>
}

export async function servePage(opts: { file?: boolean } = {}): Promise<Served> {
  const noop = async () => {}
  if (opts.file && process.env.FILE)
    return { url: 'file://' + path.resolve(process.env.FILE), close: noop }
  if (process.env.URL) return { url: process.env.URL, close: noop }
  const { createServer } = await import('vite')
  const server = await createServer({
    root: ROOT,
    logLevel: 'silent',
    clearScreen: false,
    server: { port: 0, host: '127.0.0.1', hmr: false, watch: null },
  })
  await server.listen()
  const addr = server.httpServer?.address() as AddressInfo | string | null | undefined
  if (!addr || typeof addr === 'string') {
    await server.close()
    throw new Error('could not start the Vite dev server')
  }
  return { url: `http://127.0.0.1:${addr.port}/`, close: () => server.close() }
}

const tracked = new Set<{ proc: ChildProcess; profile: string }>()
let hooked = false

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

function killAll() {
  if (!tracked.size) return
  for (const t of tracked) {
    try {
      t.proc.kill('SIGKILL')
    } catch {}
  }
  // Chrome's helper processes can still write to the profile for a moment after the main process dies.
  pause(300)
  for (const t of tracked) {
    try {
      fs.rmSync(t.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {}
  }
  tracked.clear()
}

/** Registers a Chrome process and its profile directory for cleanup. Call the result once Chrome is closed normally: it kills Chrome with SIGKILL if it is still running, then stops tracking it. */
export function trackChrome(proc: ChildProcess, profile: string): () => void {
  if (!hooked) {
    hooked = true
    process.on('exit', killAll)
    for (const [sig, code] of [
      ['SIGINT', 130],
      ['SIGTERM', 143],
    ] as const)
      process.on(sig, () => {
        killAll()
        process.exit(code)
      })
  }
  const entry = { proc, profile }
  tracked.add(entry)
  return () => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL')
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {}
    tracked.delete(entry)
  }
}
