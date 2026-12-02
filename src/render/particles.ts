const duration = 500
const shardCount = 12
const directions = Array.from({ length: shardCount }, (_, index) => {
  const angle = index * 2 * Math.PI / shardCount
  return { dx: Math.cos(angle), dy: Math.sin(angle) }
})

type Burst = { xFrac: number; yFrac: number; started: number }

export function createParticles(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (context === null) return { burst() {}, clear() {} }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let bursts: Burst[] = []
  let frame: number | undefined

  const draw = (now: number): void => {
    const { width, height } = canvas
    context.clearRect(0, 0, width, height)
    bursts = reducedMotion.matches ? [] : bursts.filter(({ started }) => now < started + duration)

    const ratio = window.devicePixelRatio
    const size = 5 * ratio
    for (const { xFrac, yFrac, started } of bursts) {
      const progress = Math.max(0, now - started) / duration
      const distance = (5 + 36 * progress) * ratio
      context.globalAlpha = 1 - progress
      for (const [index, { dx, dy }] of directions.entries()) {
        const x = xFrac * width + dx * distance
        const y = yFrac * height + dy * distance
        context.fillStyle = index % 2 === 0 ? '#b45309' : '#f59e0b'
        context.beginPath()
        context.moveTo(x + dx * size, y + dy * size)
        context.lineTo(x - dy * size / 2, y + dx * size / 2)
        context.lineTo(x + dy * size / 2, y - dx * size / 2)
        context.fill()
      }
    }
    frame = bursts.length > 0 ? window.requestAnimationFrame(draw) : undefined
  }

  return {
    burst(xFrac: number, yFrac: number): void {
      if (reducedMotion.matches) return
      const ratio = window.devicePixelRatio
      canvas.width = Math.round(canvas.clientWidth * ratio)
      canvas.height = Math.round(canvas.clientHeight * ratio)
      bursts.push({ xFrac, yFrac, started: performance.now() })
      frame ??= window.requestAnimationFrame(draw)
    },
    clear(): void {
      if (frame === undefined) return
      window.cancelAnimationFrame(frame)
      frame = undefined
      bursts = []
      context.clearRect(0, 0, canvas.width, canvas.height)
    },
  }
}
