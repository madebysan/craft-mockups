import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useAppStore } from '../store/appStore'

/** The scene draws on demand: any change to the settings asks for one new frame, after React has applied it. */
export function SceneInvalidator() {
  const invalidate = useThree((s) => s.invalidate)
  const settings = useAppStore()
  useEffect(() => invalidate(), [settings, invalidate])
  return null
}
