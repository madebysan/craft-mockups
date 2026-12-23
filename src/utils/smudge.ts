/**
 * Fingerprints, smears and dust for the screen, drawn here so there's no photo to license or download.
 * Light marks on black: the material adds them to whatever is on the screen.
 */
const WIDTH = 1024
const HEIGHT = 1536

/** Repeatable random numbers, so the marks stay put between sessions */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

export function drawSmudges(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')!
  const random = seeded(41)
  const between = (min: number, max: number) => min + random() * (max - min)
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  // Greasy patches, wide and faint
  for (let i = 0; i < 22; i++) {
    const [x, y, r] = [between(0, WIDTH), between(0, HEIGHT), between(90, 260)]
    const patch = ctx.createRadialGradient(x, y, 0, x, y, r)
    patch.addColorStop(0, `rgba(255, 255, 255, ${between(0.02, 0.05)})`)
    patch.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = patch
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // Fingerprints: broken, slightly wobbly ridges inside an oval
  for (let i = 0; i < 26; i++) {
    const [w, h, strength] = [between(34, 52), between(48, 74), between(0.1, 0.34)]
    ctx.save()
    ctx.translate(between(0, WIDTH), between(0, HEIGHT))
    ctx.rotate(between(-0.9, 0.9))
    for (let ring = 0.12; ring < 1; ring += 0.06) {
      const wobble = between(-1.5, 1.5)
      for (let a = 0; a < Math.PI * 2; a += 0.22) {
        if (random() < 0.3) continue
        ctx.strokeStyle = `rgba(255, 255, 255, ${strength * between(0.35, 1) * (1.1 - ring * 0.6)})`
        ctx.lineWidth = between(0.8, 1.6)
        ctx.beginPath()
        ctx.ellipse(wobble, h * 0.12 * (1 - ring), w * ring, h * ring, 0, a, a + 0.2)
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  // Swipes: bundles of hairlines dragged the same way
  for (let i = 0; i < 9; i++) {
    const [x, y, length, angle] = [between(0, WIDTH), between(0, HEIGHT), between(90, 260), between(-0.7, 0.7)]
    for (let line = 0; line < 16; line++) {
      const offset = (line - 8) * between(1.5, 3)
      ctx.strokeStyle = `rgba(255, 255, 255, ${between(0.02, 0.12)})`
      ctx.lineWidth = between(0.8, 2)
      ctx.beginPath()
      ctx.moveTo(x + offset * Math.sin(angle) + between(-14, 14), y + offset)
      ctx.lineTo(x + Math.cos(angle) * length, y + offset + Math.sin(angle) * length)
      ctx.stroke()
    }
  }

  // Dust
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${between(0.08, 0.5)})`
    ctx.beginPath()
    ctx.arc(between(0, WIDTH), between(0, HEIGHT), between(0.4, 1.5), 0, Math.PI * 2)
    ctx.fill()
  }
  return canvas
}
