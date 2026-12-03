import { rewardGlyph, terrainGlyph } from '../render/board'
import { loadSpriteImages, robotSprites } from '../render/sprites'
import { defaultSkin } from '../save/skins'
import type { Level, Placement } from '../sim/level'
import { cellIndex, cellPosition } from '../sim/model'
import { createState, step, type SimState } from '../sim/state'
import { tiles } from '../sim/tiles'
import { tuning } from '../sim/tuning'
import { shareCaption } from '../ui/copy'

const WEBM = 'video/webm'
const PNG = 'image/png'
const WIDTH = 360
const CAPTION_HEIGHT = 44

function drawFrame(
  ctx: CanvasRenderingContext2D,
  state: SimState,
  caption: string,
  [mark, body]: ReturnType<typeof robotSprites>,
  images: ReadonlyMap<string, HTMLImageElement>,
): void {
  const { width, height } = state.grid
  const boardHeight = ctx.canvas.height - CAPTION_HEIGHT
  const size = boardHeight / height
  const left = (ctx.canvas.width - width * size) / 2
  const rewards = new Map(state.rewards.map(({ kind, pos }) => [cellIndex(pos, width), rewardGlyph[kind]]))
  const robot = cellIndex(state.robot.pos, width)

  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)

  function drawSprite(id: string, x: number, y: number, width: number): void {
    if (id !== '') ctx.drawImage(images.get(id)!, x - width / 2, y - width / 2, width, width)
  }

  for (const [index, cell] of state.cells.entries()) {
    const { x, y } = cellPosition(index, width)
    const cellX = left + x * size
    const cellY = y * size
    const centerX = cellX + size / 2
    const centerY = cellY + size / 2
    const terrain = terrainGlyph[cell]
    const reward = rewards.get(index)
    const glyph = reward ?? terrain
    ctx.fillStyle = cell === 'broken' ? '#fecaca' : '#e2e8f0'
    ctx.fillRect(cellX + 1, cellY + 1, size - 2, size - 2)
    const occupied = index === robot
    const shiftRobot = occupied && glyph !== ''
    const showTerrain = reward !== undefined && terrain !== ''
    const cornerSize = size * 0.36
    if (shiftRobot) drawSprite(glyph, centerX + size * 0.27, centerY - size * 0.26, cornerSize)
    if (showTerrain) drawSprite(terrain, centerX - size * 0.27, centerY - size * 0.26, cornerSize)
    if (occupied) {
      const offset = shiftRobot ? size * 0.08 : 0
      drawSprite(body, centerX - offset, centerY + offset, size * 0.7)
      drawSprite(mark, centerX - offset, centerY + offset, size * 0.7)
    } else {
      drawSprite(glyph, centerX, centerY, size * 0.7)
    }
  }

  ctx.fillStyle = '#172554'
  ctx.fillRect(0, boardHeight, ctx.canvas.width, CAPTION_HEIGHT)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 16px system-ui, sans-serif'
  ctx.fillText(caption, ctx.canvas.width / 2, boardHeight + CAPTION_HEIGHT / 2, ctx.canvas.width - 24)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function hasVideoFrame(blob: Blob): Promise<boolean> {
  const video = document.createElement('video')
  const url = URL.createObjectURL(blob)
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    // A recorder can finish with container metadata and no decodable frames.
    return await new Promise<boolean>((resolve) => {
      video.onloadeddata = () => resolve(true)
      video.onerror = () => resolve(false)
      video.preload = 'auto'
      timeout = setTimeout(() => resolve(false), 2000)
      video.src = url
    })
  } finally {
    clearTimeout(timeout)
    video.onloadeddata = video.onerror = null
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

async function recordWebM(
  canvas: HTMLCanvasElement,
  frames: readonly SimState[],
  paint: (state: SimState) => void,
): Promise<Blob | undefined> {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported(WEBM) ||
      typeof canvas.captureStream !== 'function') return

  const stream = canvas.captureStream()
  try {
    const recorder = new MediaRecorder(stream, { mimeType: WEBM })
    const chunks: Blob[] = []
    const stopped = new Promise<Blob | undefined>((resolve) => {
      recorder.addEventListener('dataavailable', ({ data }) => chunks.push(data))
      recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: WEBM })), { once: true })
      recorder.addEventListener('error', () => resolve(undefined), { once: true })
    })

    recorder.start()
    for (const frame of frames) {
      if (recorder.state === 'inactive') return
      paint(frame)
      await delay(frame.status === 'running' ? tuning.tickMs : 1000)
    }
    // A final sample gives the still frame a closing timestamp.
    paint(frames.at(-1)!)
    await delay(50)
    if (recorder.state !== 'inactive') recorder.stop()
    return await stopped
  } finally {
    for (const track of stream.getTracks()) track.stop()
  }
}

async function deliver(file: File, caption: string): Promise<boolean> {
  const files = [file]
  if (typeof navigator.share === 'function' && navigator.canShare?.({ files })) {
    // Recording can outlast the activation from the original click.
    if (navigator.userActivation?.isActive === false) return false
    try {
      await navigator.share({ files, text: caption })
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return true
    }
  }

  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

export async function prepareReplay(
  level: Level,
  placements: readonly Placement[],
  skin: string = defaultSkin.glyph,
) {
  let final = createState(level, placements)
  const frames = [final]
  while (final.status === 'running') {
    final = step(final)
    frames.push(final)
  }
  const caption = shareCaption(final, final.status)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = level.height * Math.floor(WIDTH / Math.max(level.width, level.height)) + CAPTION_HEIGHT
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('Replay needs a 2D canvas')
  const robot = robotSprites(skin, level.robot)
  const images = await loadSpriteImages([...Object.values(tiles).map(({ glyph }) => glyph), ...robot])
  const paint = (state: SimState) => drawFrame(ctx, state, caption, robot, images)

  let blob = await recordWebM(canvas, frames, paint).catch(() => undefined)
  if (blob === undefined || blob.size === 0 || blob.size > tuning.shareMaxBytes || !await hasVideoFrame(blob)) {
    paint(final)
    blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((image) => {
        if (image === null) reject(new Error('Could not export replay image'))
        else resolve(image)
      }, PNG)
    })
  }

  const extension = blob.type === WEBM ? 'webm' : 'png'
  const file = new File([blob], `reward-hacker-${level.id}.${extension}`, { type: blob.type })
  return () => deliver(file, caption)
}
