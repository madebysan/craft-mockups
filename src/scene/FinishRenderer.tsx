import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { DepthOfFieldEffect, EffectComposer } from 'postprocessing'
import { useAppStore } from '../store/appStore'
import { buildComposer, editorLens, setLens } from '../render/finish'

/**
 * Draws the preview through the same passes as exports (src/render/finish.ts), so
 * what the editor shows is what exports. The background, vignette and grain come
 * from the viewport's CSS here; exports paint the same ones onto the frame.
 */
export function FinishRenderer() {
  const { gl, scene, camera, size, invalidate } = useThree()
  // Rebuild the passes when an effect is added, removed, muted or changed
  const passes = useAppStore((s) => [
    s.blurMode, s.tiltShift, s.tiltShiftPosition, s.tiltShiftAngle,
    s.sharpen, s.bloom, s.mutedEffects.join(','),
  ].join('|'))
  const built = useRef<{ composer: EffectComposer; dof: DepthOfFieldEffect } | null>(null)

  useEffect(() => {
    const result = buildComposer(gl, scene, camera, useAppStore.getState(), size.height * gl.getPixelRatio())
    result.composer.setSize(size.width, size.height, false)
    built.current = result
    invalidate()
    return () => {
      built.current = null
      result.composer.dispose()
    }
  }, [passes, gl, scene, camera, size.width, size.height, invalidate])

  // Click-to-focus: a click on the device (not a drag) sets the lens focus point
  useEffect(() => {
    const canvas = gl.domElement
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY } }
    const onUp = (e: PointerEvent) => {
      const state = useAppStore.getState()
      if (!down || state.blurMode !== 'lens' || state.blurFocusMode !== 'click') return
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
      const rect = canvas.getBoundingClientRect()
      const pointer = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      )
      const ray = new THREE.Raycaster()
      ray.setFromCamera(pointer, camera)
      const hit = ray.intersectObjects(scene.children, true).find((h) => (h.object as THREE.Mesh).isMesh)
      if (hit) state.setBlurFocus([hit.point.x, hit.point.y, hit.point.z])
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp)
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
    }
  }, [gl, camera, scene])

  useFrame((state) => {
    const current = built.current
    if (!current) return
    const look = useAppStore.getState()
    const lens = editorLens(look, state.scene, state.camera)
    setLens(current.dof, lens.blur, lens.focusRange, lens.target, state.size.height * state.gl.getPixelRatio())
    // Video recording captures this canvas, so it keeps the background; otherwise the
    // viewport's CSS shows it, untouched by tone mapping, as exports paint it
    const recording = look.isRecording || look.bulkExportProgress !== null
    const background = state.scene.background
    if (!recording) state.scene.background = null
    state.gl.setClearColor(0x000000, 0)
    current.composer.render()
    state.scene.background = background
  }, 1)

  return null
}
