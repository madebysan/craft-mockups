import test from 'node:test'
import assert from 'node:assert/strict'
import { toCraftSet, timelineShot } from './ultramock.mjs'

const convert = (scenes) => toCraftSet({ name: 'test', id: '1', payload: { timeline: { scenes } } })

// Looks shots up the way scripts/craft.mjs does
function tiltAt(set, seconds) {
  const byName = new Map(set.shots.map((shot) => [shot.name.toLowerCase(), shot]))
  assert.equal(byName.size, set.shots.length, 'every shot name is unique, ignoring case')
  return timelineShot(set.timeline, byName, seconds, (shot) => shot).tiltY
}

test('scenes with the same name keep their own camera', () => {
  const set = convert([
    { name: 'Shot', duration: 2, baseState: { tiltY: -40 } },
    { name: 'shot', duration: 2, baseState: { tiltY: 40 } },
    { name: 'Shot 2', duration: 2, baseState: { tiltY: 10 } },
  ])
  assert.deepEqual([1, 3, 5].map((s) => tiltAt(set, s)), [-40, 40, 10])
  assert.deepEqual(set.video, set.timeline.map((scene) => scene.scene))
})

test('a scene named like a generated keyframe keeps its name and camera', () => {
  const set = convert([
    { name: 'Shot', duration: 2, keyframes: [{ t: 0, state: { tiltY: -40 } }] },
    { name: 'Shot key 1', duration: 2, baseState: { tiltY: 40 } },
  ])
  assert.deepEqual([1, 3].map((s) => tiltAt(set, s)), [-40, 40])
  assert.deepEqual(set.video, ['Shot', 'Shot key 1'])
})

test('unnamed scenes are listed under the name they are given', () => {
  const set = convert([
    { duration: 2, baseState: { tiltY: -40 } },
    { duration: 2, baseState: { tiltY: 40 } },
  ])
  assert.deepEqual([1, 3].map((s) => tiltAt(set, s)), [-40, 40])
  assert.deepEqual(set.video, ['shot 1', 'shot 2'])
})

test('names that are already unique stay as they are', () => {
  const set = convert([
    { name: 'Hero', duration: 1, keyframes: [{ t: 0, state: {} }, { t: 1, state: {} }] },
    { name: 'Side', duration: 1 },
  ])
  assert.deepEqual(set.shots.map((shot) => shot.name), ['Hero', 'Hero key 1', 'Hero key 2', 'Side'])
  assert.deepEqual(set.video, ['Hero', 'Side'])
})
