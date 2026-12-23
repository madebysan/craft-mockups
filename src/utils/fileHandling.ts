import { useAppStore } from '../store/appStore'

/**
 * Handle dropped/selected files — routes videos to setVideo,
 * images to addScreenshots. Shared by MediaCard and Viewport.
 */
export function handleDroppedFiles(files: FileList | File[]) {
  const fileArr = Array.from(files)
  if (!fileArr.length) return

  // Single video file
  if (fileArr.length === 1 && fileArr[0].type.startsWith('video/')) {
    const url = URL.createObjectURL(fileArr[0])
    useAppStore.getState().setVideo(url)
    return
  }

  // Filter to images and add as screenshots
  const imageFiles = fileArr.filter((f) => f.type.startsWith('image/'))
  if (imageFiles.length > 0) {
    useAppStore.getState().addScreenshots(imageFiles)
  }
}
