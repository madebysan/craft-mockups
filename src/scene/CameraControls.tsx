import { useRef, useEffect, useCallback, type ComponentRef } from 'react'
import { useThree, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useAppStore } from '../store/appStore'
import { withoutHistory } from '../store/history'
import { CAMERA, framePreset } from '../utils/constants'

let handledResetTrigger = 0

export function CameraControls() {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera, invalidate } = useThree()
  const resetCameraTrigger = useAppStore((s) => s.resetCameraTrigger)
  const activePreset = useAppStore((s) => s.activePreset)
  const cameraZoom = useAppStore((s) => s.cameraZoom)
  const cameraRotateH = useAppStore((s) => s.cameraRotateH)
  const cameraRotateV = useAppStore((s) => s.cameraRotateV)
  const cameraPanX = useAppStore((s) => s.cameraPanX)
  const cameraPanY = useAppStore((s) => s.cameraPanY)
  const cameraRoll = useAppStore((s) => s.cameraRoll)
  const cameraFov = useAppStore((s) => s.cameraFov)
  const updatingFromOrbit = useRef(false)
  const interacting = useRef(false)

  // Animation state
  const animating = useRef(false)
  const resetStarted = useRef(false)
  const fromRoll = useRef(0)
  const animStart = useRef(0)
  const fromPos = useRef(new THREE.Vector3())
  const toPos = useRef(new THREE.Vector3())
  const fromTarget = useRef(new THREE.Vector3())
  const toTarget = useRef(new THREE.Vector3())

  const syncCameraToStore = useCallback(() => {
    if (!controlsRef.current) return

    const target = controlsRef.current.target
    const pos = camera.position
    const dx = pos.x - target.x
    const dy = pos.y - target.y
    const dz = pos.z - target.z
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const hDist = Math.sqrt(dx * dx + dz * dz)
    const rotH = (Math.atan2(dx, -dz) * 180) / Math.PI
    const rotV = (Math.atan2(dy, hDist) * 180) / Math.PI

    const state = useAppStore.getState()
    if (
      Math.abs(state.cameraZoom - dist) > 0.1 ||
      Math.abs(state.cameraRotateH - rotH) > 0.5 ||
      Math.abs(state.cameraRotateV - rotV) > 0.5 ||
      Math.abs(state.cameraPanX - target.x) > 0.05 ||
      Math.abs(state.cameraPanY - target.y) > 0.05
    ) {
      updatingFromOrbit.current = true
      useAppStore.setState({
        cameraZoom: Math.round(dist * 10) / 10,
        cameraRotateH: Math.round(rotH),
        cameraRotateV: Math.round(rotV),
        cameraPanX: Math.round(target.x * 10) / 10,
        cameraPanY: Math.round(target.y * 10) / 10,
        activePreset: null,
      })
    }
  }, [camera])

  // Show the angle's real numbers in the camera controls, so the next change starts from what's on screen
  const readAngleIntoStore = useCallback(() => {
    if (!controlsRef.current) return
    const target = controlsRef.current.target
    const offset = camera.position.clone().sub(target)
    const round = (v: number) => Math.round(v * 100) / 100
    withoutHistory(() =>
      useAppStore.setState({
        cameraZoom: round(offset.length()),
        cameraRotateH: round((Math.atan2(offset.x, -offset.z) * 180) / Math.PI),
        cameraRotateV: round((Math.atan2(offset.y, Math.hypot(offset.x, offset.z)) * 180) / Math.PI),
        cameraPanX: round(target.x),
        cameraPanY: round(target.y),
      })
    )
  }, [camera])

  // Smooth camera transition when preset changes
  useEffect(() => {
    if (!activePreset || !controlsRef.current) return
    fromPos.current.copy(camera.position)
    fromTarget.current.copy(controlsRef.current.target)
    const { position, target } = framePreset(activePreset, useAppStore.getState().cameraFov)
    toPos.current.set(...position)
    toTarget.current.set(...target)
    fromRoll.current = Math.atan2(camera.up.x, camera.up.y)
    animStart.current = performance.now()
    animating.current = true
    invalidate()
  }, [activePreset, camera, invalidate])

  // Reset camera. Remembers the last reset it ran: changing the device or lighting
  // remounts the scene, and a remount must not replay an old reset.
  useEffect(() => {
    if (resetCameraTrigger > handledResetTrigger && controlsRef.current) {
      handledResetTrigger = resetCameraTrigger
      fromPos.current.copy(camera.position)
      fromTarget.current.copy(controlsRef.current.target)
      toPos.current.set(...CAMERA.position)
      toTarget.current.set(0, 0, 0)
      fromRoll.current = Math.atan2(camera.up.x, camera.up.y)
      animStart.current = performance.now()
      animating.current = true
      resetStarted.current = true
      invalidate()
    }
  }, [resetCameraTrigger, camera, invalidate])

  // Apply slider values — convert spherical to cartesian
  useEffect(() => {
    // Skip if this update came from orbit sync (prevent feedback loop)
    if (updatingFromOrbit.current) {
      updatingFromOrbit.current = false
      return
    }
    // A reset that just started animates to the new values by itself
    if (resetStarted.current) {
      resetStarted.current = false
      return
    }
    // While an angle is chosen, its animation owns the camera
    if (activePreset !== null) return
    if (!controlsRef.current) return
    animating.current = false

    const hRad = (cameraRotateH * Math.PI) / 180
    const vRad = (cameraRotateV * Math.PI) / 180
    const dist = cameraZoom

    // Spherical to cartesian (camera on -Z side by default)
    const x = dist * Math.sin(hRad) * Math.cos(vRad)
    const y = dist * Math.sin(vRad)
    const z = -dist * Math.cos(hRad) * Math.cos(vRad)

    camera.position.set(x + cameraPanX, y + cameraPanY, z)
    controlsRef.current.target.set(cameraPanX, cameraPanY, 0)
    controlsRef.current.update()

    // Apply roll (rotation around the camera's look-at axis)
    const rollRad = (cameraRoll * Math.PI) / 180
    camera.up.set(Math.sin(rollRad), Math.cos(rollRad), 0)
    camera.lookAt(cameraPanX, cameraPanY, 0)
    invalidate()
  }, [cameraZoom, cameraRotateH, cameraRotateV, cameraPanX, cameraPanY, cameraRoll, activePreset, resetCameraTrigger, camera, invalidate])

  // Field of view. A narrow view looks flatter and suits close-ups.
  const getThree = useThree((s) => s.get)
  useEffect(() => {
    const perspCamera = getThree().camera as THREE.PerspectiveCamera
    perspCamera.fov = cameraFov
    perspCamera.updateProjectionMatrix()
    invalidate()
  }, [cameraFov, getThree, invalidate])

  // Animation loop
  useFrame(() => {
    if (!controlsRef.current) return

    if (!animating.current) return
    const elapsed = performance.now() - animStart.current
    const duration = CAMERA.animationDuration
    const t = Math.min(elapsed / duration, 1)
    const ease = 1 - Math.pow(1 - t, 3)

    camera.position.lerpVectors(fromPos.current, toPos.current, ease)
    controlsRef.current.target.lerpVectors(
      fromTarget.current,
      toTarget.current,
      ease
    )
    const toRoll = (useAppStore.getState().cameraRoll * Math.PI) / 180
    const roll = fromRoll.current + (toRoll - fromRoll.current) * ease
    camera.up.set(Math.sin(roll), Math.cos(roll), 0)
    controlsRef.current.update()
    invalidate()

    if (t >= 1) {
      animating.current = false
      if (useAppStore.getState().activePreset) readAngleIntoStore()
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      minDistance={CAMERA.minDistance}
      maxDistance={CAMERA.maxDistance}
      enableDamping={false}
      enablePan
      panSpeed={0.5}
      rotateSpeed={CAMERA.rotateSpeed * 4}
      zoomSpeed={1.2}
      onStart={() => {
        interacting.current = true
        invalidate()
      }}
      onEnd={() => {
        interacting.current = false
        controlsRef.current?.update()
        syncCameraToStore()
        invalidate()
      }}
      onChange={() => {
        if (animating.current) return
        if (!interacting.current) {
          syncCameraToStore()
        }
        invalidate()
      }}
    />
  )
}
