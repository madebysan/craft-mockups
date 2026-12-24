import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('./craft.mjs', import.meta.url))

function craft(...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
  assert.equal(status, 0, stderr)
  return JSON.parse(stdout)
}

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  return dir
}

test('from-ultramock keeps an existing file and reports the one it wrote', (t) => {
  const dir = tempDir(t)
  const project = path.join(dir, 'project.json')
  const out = path.join(dir, 'sets', 'set.json')
  fs.writeFileSync(project, JSON.stringify({ name: 'x', id: '1', payload: { timeline: { scenes: [{ name: 'Hero', duration: 1 }] } } }))

  assert.deepEqual(craft('from-ultramock', project, '--out', out).files, [out])
  fs.writeFileSync(out, 'tuned by hand')

  const second = path.join(dir, 'sets', 'set-2.json')
  assert.deepEqual(craft('from-ultramock', project, '--out', out).files, [second])
  assert.equal(fs.readFileSync(out, 'utf8'), 'tuned by hand')
  assert.equal(JSON.parse(fs.readFileSync(second, 'utf8')).shots[0].name, 'Hero')
})

const missing = ['magick', 'ffmpeg', 'ffprobe'].find((tool) => spawnSync(tool, ['-version']).error)
  ?? (fs.existsSync('/System/Library/Fonts/Helvetica.ttc') ? null : 'Helvetica')

test('compare keeps earlier sheets and reports the ones it wrote', { skip: missing ? `needs ${missing}` : false }, (t) => {
  const dir = tempDir(t)
  const folders = ['ultramock', 'craft'].map((name) => path.join(dir, name))
  for (const folder of folders) {
    fs.mkdirSync(folder)
    assert.equal(spawnSync('magick', ['-size', '64x36', 'xc:red', path.join(folder, 'a - hero.png')]).status, 0)
    assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=64x36:r=10:d=1', path.join(folder, 'a.mp4')]).status, 0)
  }
  const out = path.join(dir, 'out')
  const names = ['stills-side-by-side.jpg', 'side-by-side.mp4', 'video-frames.jpg']
  fs.mkdirSync(out)
  for (const name of names) fs.writeFileSync(path.join(out, name), 'earlier')

  const { files } = craft('compare', '--ultramock', folders[0], '--craft', folders[1], '--out', out)
  assert.deepEqual(files.map((f) => path.basename(f)), ['stills-side-by-side-2.jpg', 'side-by-side-2.mp4', 'video-frames-2.jpg'])
  for (const file of files) assert.ok(fs.statSync(file).size > 100, `${file} was written`)
  for (const name of names) assert.equal(fs.readFileSync(path.join(out, name), 'utf8'), 'earlier')
})
