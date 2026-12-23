// Checks that the built dist/index.html is one self-contained file that holds the game
// and its link preview tags.
import fs from 'node:fs'
import path from 'node:path'
const FILE = path.resolve(
  process.env.FILE || path.join(path.dirname(import.meta.dirname), 'dist', 'index.html'),
)

function fail(msg: string) {
  console.log('FAIL: ' + msg)
  process.exit(1)
}

if (!fs.existsSync(FILE)) fail(FILE + ' does not exist (run npm run build)')
const html = fs.readFileSync(FILE, 'utf8')
// Link preview tags for chat apps, with an image that is in the repo.
const SITE = 'https://gregrickaby.github.io/cinderwatch/'
const metas = html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? []
function meta(name: string) {
  const id = new RegExp(`\\s(?:property|name)\\s*=\\s*["']${name}["']`, 'i')
  const tag = metas.find((t) => id.test(t))
  const content = tag?.match(/\scontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  return (content?.[1] ?? content?.[2] ?? '').trim()
}
for (const n of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type', 'twitter:card'])
  if (!meta(n)) fail('missing the ' + n + ' tag')
if (meta('og:url') !== SITE) fail('og:url must be ' + SITE)
const image = meta('og:image')
if (!image.startsWith(SITE + 'media/')) fail('og:image must start with ' + SITE + 'media/')
const imageFile = path.join(path.dirname(import.meta.dirname), image.slice(SITE.length))
if (!fs.statSync(imageFile, { throwIfNoEntry: false })?.isFile())
  fail('og:image file is not in the repo: ' + image.slice(SITE.length))
const bad: [RegExp, string][] = [
  [/<script[^>]*\ssrc\s*=/i, '<script src=...>'],
  [/type\s*=\s*["']module["'][^>]*\ssrc\s*=/i, 'type="module" src=...'],
  [/modulepreload/i, 'modulepreload'],
  [/\bfrom\s*["']https?:\/\//, 'import from a URL'],
  [/\bimport\s*\(\s*["']https?:\/\//, 'dynamic import from a URL'],
  [/<link[^>]*rel=["']stylesheet["']/i, 'external stylesheet'],
]
for (const [re, label] of bad) if (re.test(html)) fail('found ' + label)
// The loading screen: its markup, the label the canvas loader draws, and some board step names it lists.
const shipped = [
  '__cw',
  'WebGLRenderer',
  'role="status"',
  '<progress',
  'LOADING (',
  'roadbed',
  'streams',
  'cliffs',
]
for (const s of shipped) if (!html.includes(s)) fail('missing "' + s + '"')
// The Start sting is inlined once as a data URL.
const sting = html.split('data:audio/mpeg;base64,').length - 1
if (sting !== 1) fail('expected 1 inlined snare data URL, found ' + sting)
for (const f of ['LICENSE', 'node_modules/three/LICENSE'])
  if (
    !html.includes(fs.readFileSync(path.join(path.dirname(import.meta.dirname), f), 'utf8').trim())
  )
    fail('missing the text of ' + f)
console.log('ok')
