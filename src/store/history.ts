/**
 * Undo and redo for the editor's settings (device, camera, background, light, effects, export).
 * Changes that arrive close together, such as one slider drag, become a single step.
 * Media isn't covered: adding or removing screenshots can't be undone here.
 */
import { create } from 'zustand'
import { useAppStore, SETTINGS_KEYS, type AppState } from './appStore'

const KEYS = [...SETTINGS_KEYS, 'activePreset', 'backgroundImageUrl'] as const
type Snapshot = Pick<AppState, (typeof KEYS)[number]>

const STEP_GAP_MS = 400
const SETTLE_MS = 150
const MAX_STEPS = 100

function take(state: AppState): Snapshot {
  return Object.fromEntries(KEYS.map((key) => [key, state[key]])) as Snapshot
}

const same = (a: Snapshot, b: Snapshot) => KEYS.every((key) => Object.is(a[key], b[key]))

interface HistoryState {
  past: Snapshot[]
  future: Snapshot[]
}

export const useHistoryStore = create<HistoryState>(() => ({ past: [], future: [] }))

let current = take(useAppStore.getState())
let stepStart: Snapshot | null = null // state before the step now being made
let timer = 0
let ignoring = false
let ignoreUntil = 0

function closeStep() {
  window.clearTimeout(timer)
  if (!stepStart) return
  const before = stepStart
  stepStart = null
  if (same(before, current)) return
  useHistoryStore.setState((h) => ({ past: [...h.past, before].slice(-MAX_STEPS), future: [] }))
}

useAppStore.subscribe((state) => {
  const next = take(state)
  if (same(next, current)) return
  if (!ignoring && performance.now() > ignoreUntil) {
    stepStart ??= current
    window.clearTimeout(timer)
    timer = window.setTimeout(closeStep, STEP_GAP_MS)
  }
  current = next
})

/** Run a store update that isn't a user edit, e.g. reading the camera back after an angle change. */
export function withoutHistory(update: () => void) {
  ignoring = true
  try {
    update()
  } finally {
    ignoring = false
  }
}

function restore(snapshot: Snapshot) {
  // The camera may report a rounded position back right after a restore
  ignoreUntil = performance.now() + SETTLE_MS
  useAppStore.setState(snapshot)
}

export function undo() {
  closeStep()
  const { past, future } = useHistoryStore.getState()
  const target = past.at(-1)
  if (!target) return
  useHistoryStore.setState({ past: past.slice(0, -1), future: [current, ...future] })
  restore(target)
}

export function redo() {
  closeStep()
  const { past, future } = useHistoryStore.getState()
  const target = future[0]
  if (!target) return
  useHistoryStore.setState({ past: [...past, current], future: future.slice(1) })
  restore(target)
}
