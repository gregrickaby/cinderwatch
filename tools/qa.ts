// Runs the browser checks one at a time against one dev server, and prints `ok` or one line per failing check.
// Usage: npm run qa [name ...]   (names are the tools/check-<name>.ts scripts except check-dist, e.g. camera share)
// Each check gets 5 minutes; QA_TIMEOUT=<seconds> changes that. A check over the limit gets SIGTERM, then SIGKILL 5 s later, and counts as a failure.
// A second Ctrl+C exits at once; the running check still cleans up after itself.
// FILE=<built page> and URL=<address> work as in the checks; URL is set for the checks from the server it starts.
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { servePage } from './serve.ts'

const DIR = import.meta.dirname
const names = fs
  .readdirSync(DIR)
  .map((f) => /^check-(.+)\.ts$/.exec(f)?.[1])
  .filter((n): n is string => !!n && n !== 'dist')
  .sort()
const wanted = process.argv.slice(2)
const bad = wanted.filter((n) => !names.includes(n))
if (bad.length) {
  console.error(`Unknown check: ${bad.join(', ')}. Valid names: ${names.join(', ')}`)
  process.exit(2)
}
const list = wanted.length ? wanted : names

const LIMIT = process.env.QA_TIMEOUT ? +process.env.QA_TIMEOUT : 300
// setTimeout fires after 1 ms for any delay over 2^31 - 1 ms
if (!Number.isFinite(LIMIT) || LIMIT <= 0 || LIMIT * 1000 > 2 ** 31 - 1) {
  console.error('QA_TIMEOUT must be a positive number of seconds, at most 2147483')
  process.exit(2)
}

let stopped: 'SIGINT' | 'SIGTERM' | null = null
let running: ChildProcess | null = null

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, () => {
    if (stopped) process.exit(stopped === 'SIGINT' ? 130 : 143)
    stopped = sig
    running?.kill(sig)
  })

function runCheck(name: string, url: string): Promise<string | null> {
  return new Promise((resolve) => {
    let out = ''
    let stdout = ''
    const child = spawn(process.execPath, [path.join(DIR, `check-${name}.ts`)], {
      env: { ...process.env, URL: url },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    running = child
    let timedOut = false
    let hard: NodeJS.Timeout | undefined
    const soft = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
      hard = setTimeout(() => child.kill('SIGKILL'), 5000)
    }, LIMIT * 1000)
    child.stdout.on('data', (d) => {
      stdout += d
      out += d
    })
    child.stderr.on('data', (d) => (out += d))
    child.on('error', (e) => {
      clearTimeout(soft)
      resolve(`${name}: could not start: ${e.message}`)
    })
    child.on('close', (code, signal) => {
      clearTimeout(soft)
      clearTimeout(hard)
      running = null
      if (timedOut) return resolve(`${name}: timed out after ${LIMIT}s`)
      const text = out.trim().replace(/\s*\n\s*/g, ' | ')
      if (code === 0 && stdout.trim() === 'ok') return resolve(null)
      const how = signal ? `killed by ${signal}` : `exit ${code}`
      resolve(`${name}: ${text ? text.slice(0, 1500) : 'no output'} (${how})`)
    })
  })
}

const srv = await servePage()
const failures: string[] = []
try {
  for (const name of list) {
    if (stopped) break
    const f = await runCheck(name, srv.url)
    if (f) failures.push(f)
  }
} finally {
  await srv.close()
}
if (stopped) process.exit(stopped === 'SIGINT' ? 130 : 143)
console.log(failures.length ? failures.join('\n') : 'ok')
if (failures.length) process.exitCode = 1
