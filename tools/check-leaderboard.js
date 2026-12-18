// Leaderboard UI check: a player's defeat opens the name form and an AI defeat does not, bad names are refused with a message, Skip opens the Leaderboard panel with the names as text. It never saves a score.
// Usage: URL=http://localhost:5173/ node tools/check-leaderboard.js   (prints one line: ok, or what failed)
const { spawn } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const URL_BASE = process.env.URL || 'http://localhost:5173/'
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const BODY = `(async () => {
  const c = __cw, G = c.G, out = {}
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  await wait(1500)
  const ai = location.hash.includes('ai=1')
  c.UI.setManual(!ai)
  G.lives = 0
  c.tick(1 / 30, false)
  out.phase = G.phase
  const form = document.querySelector('dialog[aria-label="Save your score"]')
  for (let i = 0; i < 30 && !(form && form.open); i++) await wait(100)
  out.formOpen = !!form && form.open
  if (!form || ai) return out
  const input = form.querySelector('input')
  const button = (label) => [...form.querySelectorAll('button')].find((b) => b.textContent === label)
  const msg = form.querySelector('p[role="status"]')
  const tryName = async (v) => {
    input.value = v
    button('Save').click()
    await wait(300)
    return msg.textContent
  }
  out.msgBad = await tryName('ab')
  out.msgBlocked = await tryName('ass')
  out.msgHtml = await tryName('<i>')
  out.formStillOpen = form.open
  button('Skip').click()
  await wait(200)
  const panel = document.querySelector('dialog[aria-label="Leaderboard"]')
  out.panelOpen = !!panel && panel.open
  out.panelText = panel ? panel.textContent : ''
  return out
})()`
async function run(hash, size) {
  const port = 9300 + Math.floor(Math.random() * 500),
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cinderwatch-lb-'))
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
  try {
    let ws = null
    for (let i = 0; i < 80 && !ws; i++) {
      await sleep(150)
      try {
        const j = await (await fetch('http://127.0.0.1:' + port + '/json')).json()
        const pg = j.find((t) => t.type === 'page')
        if (pg) ws = new WebSocket(pg.webSocketDebuggerUrl)
      } catch {}
    }
    if (!ws) throw new Error('could not start Chrome at ' + CHROME + ' (set CHROME)')
    await new Promise((r) => ws.addEventListener('open', r))
    let id = 0
    const pend = new Map()
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id && pend.has(m.id)) {
        pend.get(m.id)(m)
        pend.delete(m.id)
      }
    })
    const send = (method, params = {}) =>
      new Promise((r) => {
        const i = ++id
        pend.set(i, r)
        ws.send(JSON.stringify({ id: i, method, params }))
      })
    const ev = async (e) => {
      const r = await send('Runtime.evaluate', {
        expression: e,
        returnByValue: true,
        awaitPromise: true,
      })
      if (r.result.exceptionDetails)
        throw new Error(r.result.exceptionDetails.exception.description.slice(0, 300))
      return r.result.result.value
    }
    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.navigate', { url: URL_BASE + '#seed=1&manual=1&noscale=1&' + hash })
    for (let i = 0; i < 120; i++) {
      await sleep(250)
      try {
        if (await ev('!!(window.__cw && __cw.G.B)')) break
      } catch {}
    }
    const out = await ev(BODY)
    ws.close()
    return out
  } finally {
    ch.kill()
    await sleep(200)
    try {
      fs.rmSync(prof, { recursive: true, force: true })
    } catch {}
  }
}
;(async () => {
  const fails = []
  for (const [hash, size] of [
    ['desk=1&k=1', '1440,900'],
    ['desk=0&k=1', '390,844'],
    ['desk=1&k=1&ai=1', '1440,900'],
  ]) {
    const r = await run(hash, size),
      tag = ' (' + hash + ')'
    if (hash.includes('ai=1')) {
      if (r.formOpen) fails.push('name form opened on an AI defeat' + tag)
      continue
    }
    if (r.phase !== 'defeat') fails.push('defeat did not start, phase was ' + r.phase + tag)
    if (!r.formOpen) fails.push('name form did not open on defeat' + tag)
    if (r.msgBad !== 'Use 3 letters, A to Z.') fails.push('"ab" message was: ' + r.msgBad + tag)
    if (r.msgBlocked !== 'That name is not allowed.')
      fails.push('"ass" message was: ' + r.msgBlocked + tag)
    if (r.msgHtml !== 'Use 3 letters, A to Z.') fails.push('"<i>" message was: ' + r.msgHtml + tag)
    if (r.formStillOpen === false) fails.push('form closed on a bad name' + tag)
    if (!r.panelOpen) fails.push('Skip did not open the Leaderboard panel' + tag)
    if (r.panelOpen && !/Leaderboard/.test(r.panelText))
      fails.push('panel text lacks "Leaderboard"' + tag)
  }
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})().catch((e) => {
  console.log('FAIL ' + e.message)
  process.exit(1)
})
