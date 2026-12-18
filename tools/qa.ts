// Runs the browser checks one at a time against one dev server, and prints `ok` or one line per failing check.
// Usage: npm run qa [name ...]   (names are the tools/check-<name>.ts scripts except check-dist, e.g. camera share)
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

let stopped: 'SIGINT' | 'SIGTERM' | null = null
let running: ChildProcess | null = null
for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, () => {
    stopped ??= sig
    running?.kill(sig)
  })

function runCheck(name: string, url: string): Promise<string | null> {
  return new Promise((resolve) => {
    let out = ''
    const child = spawn(process.execPath, [path.join(DIR, `check-${name}.ts`)], {
      env: { ...process.env, URL: url },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    running = child
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('error', (e) => resolve(`${name}: could not start: ${e.message}`))
    child.on('close', (code, signal) => {
      running = null
      const text = out.trim().replace(/\s*\n\s*/g, ' | ')
      if (code === 0 && text === 'ok') return resolve(null)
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
