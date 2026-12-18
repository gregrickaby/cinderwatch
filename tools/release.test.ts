import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import {
  bumpFiles,
  compareVersions,
  groupCommits,
  latestRelease,
  parseVersion,
  readFiles,
  writeFiles,
  type Files,
} from './release.ts'

const pkg = '{\n  "name": "x",\n  "version": "1.1.0",\n  "private": true\n}\n'
const lock =
  '{\n  "name": "x",\n  "version": "1.1.0",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "name": "x",\n      "version": "1.1.0",\n      "dependencies": {\n        "three": "^0.187.0"\n      }\n    },\n    "node_modules/three": {\n      "version": "0.187.0"\n    }\n  }\n}\n'
const gradle =
  'android {\n    defaultConfig {\n        minSdk = 26\n        versionCode = 3\n        versionName = "1.1.0"\n    }\n}\n'
const pbx =
  '\t\t\t\tCURRENT_PROJECT_VERSION = 3;\n\t\t\t\tMARKETING_VERSION = 1.1.0;\n\t\t\t\tFOO = 1;\n\n\t\t\t\tCURRENT_PROJECT_VERSION = 3;\n\t\t\t\tMARKETING_VERSION = 1.1.0;\n'
const files = (): Files => ({ pkg, lock, gradle, pbx })
const at = (v: string): Files => ({
  pkg: pkg.replace('1.1.0', v),
  lock: lock.replaceAll('"version": "1.1.0"', `"version": "${v}"`),
  gradle: gradle.replace('1.1.0', v),
  pbx: pbx.replaceAll('1.1.0', v),
})

test('parseVersion accepts only plain x.y.z', () => {
  assert.deepEqual(parseVersion('1.10.2'), [1, 10, 2])
  for (const bad of ['1.2', '1.2.3.4', 'v1.2.3', '1.2.3-beta', '01.2.3', '', 'a.b.c', ' 1.2.3'])
    assert.equal(parseVersion(bad), null, bad)
})

test('compareVersions is numeric', () => {
  assert.ok(compareVersions([1, 10, 0], [1, 9, 0]) > 0)
  assert.ok(compareVersions([1, 1, 0], [1, 1, 1]) < 0)
  assert.equal(compareVersions([2, 0, 0], [2, 0, 0]), 0)
})

test('latestRelease picks the highest plain vX.Y.Z tag', () => {
  assert.equal(
    latestRelease(['v1.9.0', 'v1.10.0', 'v1.2.0', 'nightly', 'v2.0.0-rc1', 'v1.11']),
    'v1.10.0',
  )
  assert.equal(latestRelease(['foo']), null)
  assert.equal(latestRelease([]), null)
})

test('groupCommits groups by type, scope and bang', () => {
  const g = groupCommits([
    { hash: 'a1', subject: 'feat: one' },
    { hash: 'b2', subject: 'feat(ui)!: two' },
    { hash: 'c3', subject: 'fix(worker): three' },
    { hash: 'd4', subject: 'chore: four' },
    { hash: 'e5', subject: 'docs(readme): five' },
    { hash: 'f6', subject: 'Update thing' },
    { hash: 'g7', subject: 'fix!: six' },
  ])
  assert.deepEqual(
    g.feat.map((c) => c.hash),
    ['a1', 'b2'],
  )
  assert.deepEqual(
    g.fix.map((c) => c.hash),
    ['c3', 'g7'],
  )
  assert.deepEqual(
    g.other.map((c) => c.hash),
    ['d4', 'e5', 'f6'],
  )
})

test('bumpFiles updates the four files and nothing else', () => {
  const r = bumpFiles(files(), '1.2.0')
  assert.equal(r.from, '1.1.0')
  assert.equal(r.build, 4)
  assert.deepEqual(r.files, {
    pkg: pkg.replace('1.1.0', '1.2.0'),
    lock: lock.replaceAll('"version": "1.1.0"', '"version": "1.2.0"'),
    gradle: gradle.replace('= 3', '= 4').replace('1.1.0', '1.2.0'),
    pbx: pbx.replaceAll('= 3;', '= 4;').replaceAll('1.1.0', '1.2.0'),
  })
  assert.ok(r.files.lock.includes('"version": "0.187.0"'))
})

test('bumpFiles compares numerically', () => {
  const f = at('1.9.0')
  assert.equal(bumpFiles(f, '1.10.0').files.pkg, f.pkg.replace('1.9.0', '1.10.0'))
  assert.throws(() => bumpFiles(f, '1.8.9'), /higher/)
})

test('bumpFiles rejects invalid, equal and lower versions', () => {
  assert.throws(() => bumpFiles(files(), '1.2'), /x\.y\.z/)
  assert.throws(() => bumpFiles(files(), 'v1.2.0'), /x\.y\.z/)
  assert.throws(() => bumpFiles(files(), '1.1.0'), /higher/)
  assert.throws(() => bumpFiles(files(), '1.0.9'), /higher/)
})

test('bumpFiles rejects files that disagree', () => {
  assert.throws(
    () => bumpFiles({ ...files(), gradle: gradle.replace('1.1.0', '1.0.1') }, '1.2.0'),
    /agree/,
  )
  assert.throws(
    () =>
      bumpFiles(
        { ...files(), lock: lock.replace('"version": "1.1.0"', '"version": "1.0.0"') },
        '1.2.0',
      ),
    /agree/,
  )
  assert.throws(() => bumpFiles({ ...files(), pbx: pbx.replace('= 3;', '= 2;') }, '1.2.0'), /agree/)
  assert.throws(
    () =>
      bumpFiles(
        {
          ...files(),
          pbx: pbx.replace('MARKETING_VERSION = 1.1.0;', 'MARKETING_VERSION = 1.0.0;'),
        },
        '1.2.0',
      ),
    /agree/,
  )
  const root = '      "version": "1.1.0"'
  const lockWith = (l: string) => () => bumpFiles({ ...files(), lock: l }, '1.2.0')
  assert.throws(lockWith(lock.replace(root, '      "version": "1.0.0"')), /agree/)
  assert.throws(lockWith(lock.replace(`${root},\n`, '')), /packages\[""\]/)
})

test('bumpFiles rejects a missing field', () => {
  assert.throws(
    () => bumpFiles({ ...files(), gradle: gradle.replace(/ *versionCode = 3\n/, '') }, '1.2.0'),
    /versionCode/,
  )
  assert.throws(
    () =>
      bumpFiles({ ...files(), gradle: gradle.replace(/ *versionName = "1.1.0"\n/, '') }, '1.2.0'),
    /versionName/,
  )
  assert.throws(() => bumpFiles({ ...files(), pbx: 'nothing' }, '1.2.0'), /MARKETING_VERSION/)
  assert.throws(
    () =>
      bumpFiles({ ...files(), pbx: pbx.replaceAll('CURRENT_PROJECT_VERSION = 3;', '') }, '1.2.0'),
    /CURRENT_PROJECT_VERSION/,
  )
  assert.throws(() => bumpFiles({ ...files(), pkg: '{}' }, '1.2.0'), /package\.json/)
  assert.throws(
    () => bumpFiles({ ...files(), lock: '{"packages":{}}' }, '1.2.0'),
    /package-lock\.json/,
  )
})

test('readFiles and writeFiles round-trip in a temp dir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-'))
  try {
    fs.mkdirSync(path.join(dir, 'android/app'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'ios/Cinderwatch.xcodeproj'), { recursive: true })
    writeFiles(dir, files())
    assert.deepEqual(readFiles(dir), files())
    writeFiles(dir, bumpFiles(readFiles(dir), '1.2.0').files)
    assert.equal(readFiles(dir).pkg, pkg.replace('1.1.0', '1.2.0'))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
