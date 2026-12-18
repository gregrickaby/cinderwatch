// Release helper. `status` lists what changed since the last published GitHub release; `bump` sets the version and build number in the package, Android and iOS files.
// Usage: node tools/release.ts status
//        node tools/release.ts bump <x.y.z>
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export type Version = [number, number, number]
export interface Files {
  pkg: string
  lock: string
  gradle: string
  pbx: string
}
export interface Commit {
  hash: string
  subject: string
}
export interface Groups {
  feat: Commit[]
  fix: Commit[]
  other: Commit[]
}

const PATHS: Record<keyof Files, string> = {
  pkg: 'package.json',
  lock: 'package-lock.json',
  gradle: 'android/app/build.gradle.kts',
  pbx: 'ios/Cinderwatch.xcodeproj/project.pbxproj',
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function parseVersion(s: string): Version | null {
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(s)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! - b[i]!
  return 0
}

export function latestRelease(tags: string[]): string | null {
  let best: string | null = null
  let bestV: Version | null = null
  for (const t of tags) {
    const v = t.startsWith('v') ? parseVersion(t.slice(1)) : null
    if (v && (!bestV || compareVersions(v, bestV) > 0)) {
      best = t
      bestV = v
    }
  }
  return best
}

export function groupCommits(commits: Commit[]): Groups {
  const g: Groups = { feat: [], fix: [], other: [] }
  for (const c of commits) {
    const type = /^(\w+)(\([^)]*\))?!?:/.exec(c.subject)?.[1]
    ;(type === 'feat' ? g.feat : type === 'fix' ? g.fix : g.other).push(c)
  }
  return g
}

const PKG_RE = /^(  "version": ")([^"]*)(")/m
const LOCK_ROOT_RE = /^(    "": \{\n(?:      .*\n)*?      "version": ")([^"]*)(")/m
const CODE_RE = /^(\s*versionCode = )(\d+)()$/m
const NAME_RE = /^(\s*versionName = ")([^"]*)(")$/m
const MARKETING_RE = /^(\s*MARKETING_VERSION = )([^;]*)(;)$/gm
const BUILD_RE = /^(\s*CURRENT_PROJECT_VERSION = )([^;]*)(;)$/gm

function one(text: string, re: RegExp, label: string): string {
  const m = re.exec(text)
  if (!m) throw new Error(`${label} not found`)
  return m[2]!
}

function all(text: string, re: RegExp, label: string): string[] {
  const out = [...text.matchAll(re)].map((m) => m[2]!)
  if (!out.length) throw new Error(`${label} not found`)
  return out
}

function same(values: string[], label: string): string {
  if (new Set(values).size !== 1)
    throw new Error(`${label} do not agree: ${[...new Set(values)].join(', ')}`)
  return values[0]!
}

export function bumpFiles(f: Files, next: string): { from: string; build: number; files: Files } {
  const nv = parseVersion(next)
  if (!nv) throw new Error(`version must be plain x.y.z, got "${next}"`)
  const versions = [
    one(f.pkg, PKG_RE, 'package.json version'),
    one(f.lock, PKG_RE, 'package-lock.json version'),
    one(f.lock, LOCK_ROOT_RE, 'package-lock.json packages[""] version'),
    one(f.gradle, NAME_RE, 'versionName in build.gradle.kts'),
    ...all(f.pbx, MARKETING_RE, 'MARKETING_VERSION in project.pbxproj'),
  ]
  const builds = [
    one(f.gradle, CODE_RE, 'versionCode in build.gradle.kts'),
    ...all(f.pbx, BUILD_RE, 'CURRENT_PROJECT_VERSION in project.pbxproj'),
  ]
  const from = same(versions, 'versions in the four files')
  const code = same(builds, 'build numbers in the Android and iOS files')
  const fv = parseVersion(from)
  if (!fv) throw new Error(`current version "${from}" is not plain x.y.z`)
  if (!/^\d+$/.test(code)) throw new Error(`current build number "${code}" is not a number`)
  if (compareVersions(nv, fv) <= 0) throw new Error(`version ${next} must be higher than ${from}`)
  const build = Number(code) + 1
  const sub = (text: string, re: RegExp, value: string) =>
    text.replace(re, (_m, a: string, _o: string, z: string) => a + value + z)
  return {
    from,
    build,
    files: {
      pkg: sub(f.pkg, PKG_RE, next),
      lock: sub(sub(f.lock, PKG_RE, next), LOCK_ROOT_RE, next),
      gradle: sub(sub(f.gradle, NAME_RE, next), CODE_RE, String(build)),
      pbx: sub(sub(f.pbx, MARKETING_RE, next), BUILD_RE, String(build)),
    },
  }
}

export function readFiles(root: string): Files {
  const out = {} as Files
  for (const k of Object.keys(PATHS) as (keyof Files)[])
    out[k] = fs.readFileSync(path.join(root, PATHS[k]), 'utf8')
  return out
}

export function writeFiles(root: string, f: Files): void {
  for (const k of Object.keys(PATHS) as (keyof Files)[])
    fs.writeFileSync(path.join(root, PATHS[k]), f[k])
}

function fail(msg: string): never {
  console.error(msg)
  process.exit(1)
}

function run(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function status(): void {
  let tags: string[]
  try {
    const json = run('gh', [
      'release',
      'list',
      '--exclude-drafts',
      '--exclude-pre-releases',
      '--json',
      'tagName',
      '--limit',
      '100',
    ])
    tags = (JSON.parse(json) as { tagName: string }[]).map((r) => r.tagName)
  } catch (e) {
    const err = e as Error & { stderr?: string }
    const why = err.stderr?.trim() || err.message
    return fail(`could not list GitHub releases with gh: ${why.split('\n')[0]}`)
  }
  const tag = latestRelease(tags)
  if (!tag) return fail('no published release with a vX.Y.Z tag found')
  try {
    run('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`])
  } catch {
    return fail(`tag ${tag} is not available locally; run git fetch --tags`)
  }
  const version = (
    JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string }
  ).version
  console.log(`last release: ${tag}`)
  console.log(`version: ${version}`)
  const commits = run('git', ['log', '--no-merges', '--format=%h%x09%s', `${tag}..HEAD`])
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf('\t')
      return { hash: l.slice(0, i), subject: l.slice(i + 1) }
    })
  if (!commits.length) return console.log(`no commits since ${tag}`)
  const g = groupCommits(commits)
  for (const k of ['feat', 'fix', 'other'] as const) {
    if (!g[k].length) continue
    console.log(`\n${k}`)
    for (const c of g[k]) console.log(`  ${c.hash} ${c.subject}`)
  }
}

function bump(next: string): void {
  let r: ReturnType<typeof bumpFiles>
  try {
    r = bumpFiles(readFiles(ROOT), next)
  } catch (e) {
    return fail((e as Error).message)
  }
  writeFiles(ROOT, r.files)
  console.log(`ok ${r.from} -> ${next} (build ${r.build})`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg, ...rest] = process.argv.slice(2)
  if (cmd === 'status' && arg === undefined) status()
  else if (cmd === 'bump' && arg !== undefined && !rest.length) bump(arg)
  else fail('Usage: node tools/release.ts status | bump <x.y.z>')
}
