import { useState } from 'react'
import { Pause, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useAppStore } from '../store/appStore'
import { handleDroppedFiles } from '../utils/fileHandling'
import { activeVideoElement } from '../scene/UniversalDeviceModel'
import { IconButton } from './controls'

function FileInput() {
  return (
    <input
      type="file"
      accept="image/*,video/*"
      multiple
      onChange={(e) => {
        if (e.target.files) handleDroppedFiles(e.target.files)
        e.target.value = ''
      }}
      className="sr-only"
    />
  )
}

function VideoCard({ url }: { url: string }) {
  const [paused, setPaused] = useState(false)
  const clearVideo = useAppStore((s) => s.clearVideo)
  const play = (restart: boolean) => {
    if (!activeVideoElement) return
    if (restart) activeVideoElement.currentTime = 0
    if (restart || activeVideoElement.paused) {
      void activeVideoElement.play()
      setPaused(false)
    } else {
      activeVideoElement.pause()
      setPaused(true)
    }
  }
  return (
    <div className="craft-media">
      <video src={url} aria-label="Source video" className="craft-media-thumb" muted loop autoPlay />
      <span className="craft-row-value flex-1 !text-start">Video</span>
      <IconButton label={paused ? 'Play' : 'Pause'} icon={paused ? Play : Pause} onClick={() => play(false)} />
      <IconButton label="Restart" icon={RotateCcw} onClick={() => play(true)} />
      <IconButton label="Remove video" icon={Trash2} onClick={clearVideo} />
    </div>
  )
}

/** The screenshots or video shown on the device */
export function MediaCard() {
  const videoUrl = useAppStore((s) => s.videoUrl)
  const screenshots = useAppStore((s) => s.screenshots)
  const activeIndex = useAppStore((s) => s.activeScreenshotIndex)
  const setActiveScreenshot = useAppStore((s) => s.setActiveScreenshot)
  const removeScreenshot = useAppStore((s) => s.removeScreenshot)

  if (videoUrl) return <VideoCard url={videoUrl} />

  if (screenshots.length === 0) {
    return (
      <label className="craft-row craft-add">
        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
        Add screenshot or video
        <FileInput />
      </label>
    )
  }

  return (
    <div className="craft-media" role="list" aria-label="Screenshots">
      {screenshots.map((shot, index) => (
        <div key={shot.url} role="listitem" className="group relative">
          <button
            type="button"
            onClick={() => setActiveScreenshot(index)}
            aria-label={`Use screenshot ${index + 1}: ${shot.name}`}
            aria-pressed={index === activeIndex}
            title={shot.name}
            className="craft-media-thumb"
            data-ring={screenshots.length > 1}
          >
            <img src={shot.url} alt="" />
          </button>
          <button type="button" onClick={() => removeScreenshot(index)} aria-label={`Remove screenshot ${index + 1}`} className="craft-media-remove">
            <X size={10} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      ))}
      <label className="craft-media-thumb craft-media-add" title="Add screenshots">
        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">Add screenshots</span>
        <FileInput />
      </label>
    </div>
  )
}
