/**
 * The picture on the device until a screenshot is added. Drawn here, so it's original work with
 * no license to track, and it fits every screen shape without stretching.
 */
const MAX_SIDE = 2400

// Back to front: where the fold starts and ends (0 top, 1 bottom), how far it swells, and its colors
const FOLDS = [
  { left: 0.12, right: 0.34, swell: -0.2, from: '#3a1fb8', to: '#7a3cf0' },
  { left: 0.4, right: 0.24, swell: 0.2, from: '#7b2ff2', to: '#f0509a' },
  { left: 0.46, right: 0.58, swell: -0.2, from: '#e8407f', to: '#ff7a5c' },
  { left: 0.74, right: 0.5, swell: 0.2, from: '#ff6a4d', to: '#ffb056' },
  { left: 0.76, right: 0.86, swell: -0.16, from: '#ff9d4a', to: '#ffe0a8' },
] as const

export function drawWallpaper(width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const unit = Math.min(w, h)

  const sky = ctx.createLinearGradient(0, 0, w * 0.4, h * 0.6)
  sky.addColorStop(0, '#120b4a')
  sky.addColorStop(1, '#3420a8')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  for (const fold of FOLDS) {
    const edge = () => {
      ctx.beginPath()
      ctx.moveTo(-unit * 0.2, h * fold.left)
      ctx.bezierCurveTo(w * 0.3, h * (fold.left + fold.swell), w * 0.62, h * (fold.right - fold.swell), w + unit * 0.2, h * fold.right)
    }
    edge()
    ctx.lineTo(w + unit * 0.2, h * 1.2)
    ctx.lineTo(-unit * 0.2, h * 1.2)
    ctx.closePath()
    const fill = ctx.createLinearGradient(0, h * fold.left, w, h * fold.right + unit * 0.35)
    fill.addColorStop(0, fold.from)
    fill.addColorStop(1, fold.to)
    // Each fold casts a soft shadow on the one behind it
    ctx.save()
    ctx.shadowColor = 'rgba(20, 6, 60, 0.5)'
    ctx.shadowBlur = unit * 0.16
    ctx.shadowOffsetY = -unit * 0.02
    ctx.fillStyle = fill
    ctx.fill()
    ctx.restore()
    // and catches light along its edge
    ctx.save()
    ctx.clip()
    edge()
    // Stacked thin strokes rather than a canvas blur filter, which older Safari versions lack
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)'
    for (let i = 1; i <= 14; i++) {
      ctx.lineWidth = unit * 0.008 * i
      ctx.stroke()
    }
    ctx.restore()
  }
  return canvas
}
