import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { connect, launchChrome, parsePort } from './chrome.ts'

class FakeSocket extends EventTarget {
  readyState = 1
  sent: string[] = []
  send(data: string) {
    this.sent.push(data)
  }
  close() {
    this.readyState = 3
    this.dispatchEvent(new Event('close'))
  }
  reply(obj: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(obj) }))
  }
}

test('parsePort reads the port from the first line', () => {
  assert.equal(parsePort('64820\n/devtools/browser/abc'), 64820)
  assert.equal(parsePort(''), null)
  assert.equal(parsePort('648'), null)
  assert.equal(parsePort('abc\n'), null)
  assert.equal(parsePort('0\n'), null)
})

test('a reply settles its own command by id', async () => {
  const ws = new FakeSocket()
  const c = connect(ws)
  const a = c.send('A')
  const b = c.send('B')
  const ids = ws.sent.map((s) => JSON.parse(s).id)
  ws.reply({ id: ids[1], result: { data: 'b' } })
  ws.reply({ id: ids[0], result: { data: 'a' } })
  assert.equal((await a).result?.data, 'a')
  assert.equal((await b).result?.data, 'b')
})

test('a message without an id goes to onEvent', () => {
  const ws = new FakeSocket()
  const seen: (string | undefined)[] = []
  connect(ws, (m) => seen.push(m.method))
  ws.reply({ method: 'Page.loadEventFired', params: {} })
  assert.deepEqual(seen, ['Page.loadEventFired'])
})

test('waiting commands reject on close', async () => {
  const ws = new FakeSocket()
  const c = connect(ws)
  const p = c.send('A')
  ws.close()
  await assert.rejects(p, /closed while a command was waiting/)
  assert.equal(c.closed, true)
})

test('waiting commands reject on error', async () => {
  const ws = new FakeSocket()
  const c = connect(ws)
  const p = c.send('A')
  ws.dispatchEvent(new Event('error'))
  await assert.rejects(p, { message: 'Chrome connection failed' })
})

test('fail rejects waiting commands with the given reason', async () => {
  const ws = new FakeSocket()
  const c = connect(ws)
  const p = c.send('A')
  c.fail(new Error('boom'))
  await assert.rejects(p, /boom/)
})

test('send after close rejects and does not reach the socket', async () => {
  const ws = new FakeSocket()
  const c = connect(ws)
  ws.close()
  await assert.rejects(c.send('A'))
  assert.equal(ws.sent.length, 0)
})

async function noProfileLeft(chrome: string, reason: RegExp) {
  const saved = process.env.TMPDIR
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-test-'))
  process.env.TMPDIR = tmp
  const t = Date.now()
  try {
    await assert.rejects(
      launchChrome({ flags: [], chrome }),
      (e: Error) =>
        e.message.startsWith('could not start Chrome at ' + chrome + ' (set CHROME): ') &&
        reason.test(e.message) &&
        e.cause instanceof Error,
    )
    assert.ok(Date.now() - t < 5000)
    assert.deepEqual(fs.readdirSync(tmp), [])
  } finally {
    if (saved === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = saved
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

test('launchChrome with a missing binary rejects and leaves no profile', () =>
  noProfileLeft('/nonexistent/chrome-for-test', /ENOENT/))

test('launchChrome rejects at once when Chrome exits during startup', () =>
  noProfileLeft('/usr/bin/false', /Chrome exited/))
