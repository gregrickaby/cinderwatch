// Progress check: the top panel stacks the board name over "Battlefield N · Wave K/7", the HUD panels fit on screen (desktop and phone), and after a defeat it keeps the old board until the new one rises.
// Usage: node tools/check-progress.ts   (prints one line: ok, or what failed)
// It starts its own Vite dev server. FILE=<built page> or URL=<address> checks a page that is already there.
import { launchChrome } from './chrome.ts'
import { servePage, type Served } from './serve.ts'
let srv: Served | undefined
const GL =
  process.platform === 'darwin'
    ? ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--headless', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const BODY = `(() => { const c = __cw, G = c.G, UI = c.UI, seen = [], ys = [], orig = c.PX.text; c.PX.text = function (ctx, str, x, y) { seen.push(String(str)); ys.push(y); return orig.apply(this, arguments); };
  const nameInPanel = () => { const i = seen.findIndex(x => / · Wave /.test(x)), lh = c.PX.LINE * UI.s; return i >= 0 && seen.some((x, j) => x === G.B.bio.name && ys[i] - ys[j] > 0 && ys[i] - ys[j] < 3 * lh); };
  c.tick(1 / 30, false); const texts = seen.slice(), inPanel = nameInPanel(), cv = UI.ctx.canvas, out = { phase: G.phase, name: G.B.bio.name, level: G.level, k: G.k, texts, inPanel, W: cv.width, plates: UI.hud.map(h => [h.id, h.x, h.x + h.w]) };
  c.setPhase('defeat'); for (let i = 0; i < 400 && G.phase !== 'crumble'; i++) c.step(1 / 30); seen.length = 0; ys.length = 0; c.tick(1 / 30, false); out.crumble = seen.filter(x => / · Wave /.test(x)); out.crumbleName = nameInPanel(); c.PX.text = orig; return out; })()`
interface Out {
  phase: string
  name: string
  level: number
  k: number
  texts: string[]
  inPanel: boolean
  W: number
  plates: [string, number, number][]
  crumble: string[]
  crumbleName: boolean
}
async function run(hash: string, size: string) {
  const page = await launchChrome({
    flags: GL.concat(['--window-size=' + size, '--force-device-scale-factor=1']),
  })
  try {
    const send = page.send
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
      } catch (e) {
        if (page.closed) throw e
      }
    }
    const out = await ev(BODY)
    return out
  } finally {
    await page.close()
  }
}
;(async () => {
  srv = await servePage({ file: true })
  const fails: string[] = []
  for (const [hash, size] of [
    ['desk=1&level=3', '1440,900'],
    ['desk=0&level=3', '390,844'],
    ['desk=0&level=11&biome=ashen', '390,844'],
  ] as [string, string][]) {
    const r = (await run(hash, size)) as Out,
      tag = ' (' + hash + ' ' + size + ')',
      want = 'Battlefield ' + (r.level + 1) + ' · Wave ' + Math.max(1, r.k) + '/7'
    if (!r.texts.includes(want))
      fails.push(
        'no "' + want + '" in ' + JSON.stringify(r.texts.filter((x) => /Wave/.test(x))) + tag,
      )
    if (!r.inPanel)
      fails.push('board name "' + r.name + '" not drawn just above the progress line' + tag)
    if (r.texts.some((x) => /^Wave \d+$/.test(x)))
      fails.push('running wave total still drawn' + tag)
    if (
      !r.crumbleName ||
      !r.crumble.length ||
      !r.crumble[0]!.startsWith('Battlefield ' + (r.level + 1) + ' ')
    )
      fails.push(
        'after defeat the panel reads ' +
          JSON.stringify(r.crumble) +
          ', want the old board ' +
          r.name +
          ' ' +
          (r.level + 1) +
          tag,
      )
    for (const [id, x0, x1] of r.plates)
      if (x0 < 0 || x1 > r.W)
        fails.push(id + ' panel off screen ' + x0 + '-' + x1 + ' of ' + r.W + tag)
  }
  console.log(fails.length ? 'FAIL ' + fails.join(' | ') : 'ok')
  if (fails.length) process.exitCode = 1
})()
  .then(() => srv?.close())
  .catch(async (e) => {
    console.log('FAIL ' + e.message)
    await srv?.close()
    process.exit(1)
  })
