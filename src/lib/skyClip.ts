import type { DashboardData } from '../../shared/types'
import {
  buildSky,
  lightPosition,
  lightSize,
  radiusForShare,
  RINGS,
  SKY_EXTENT,
  skyMoments,
  TRAIL_STEPS,
  valueAt,
  weekFigure,
  type Sky,
} from './attentionSky'
import type { PortableExportPayload } from './portableExportPayload'
import { chooseSides, estimateFrame, labelsWithRoom, NAME_GAP } from './skyNames'

/** Size of the saved picture. Everything below is laid out in a drawing 432 wide and 540 high. */
export const CLIP_SIZE = { width: 1080, height: 1350 }
const SCALE = 2.5
const WIDTH = CLIP_SIZE.width / SCALE
const EDGE = 20
const MAP_TOP = 92
const MAP_HEIGHT = 372
const BAR_TOP = 478

const HOLD_START_MS = 900
/** The same for 26 and 53 weeks, so that a clip stays short. */
const PLAY_MS = 10_000
const HOLD_END_MS = 2_100

const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif'
const SERIF = '"Palatino Linotype", Palatino, Georgia, serif'

const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']

/** One repository as the redacted export names it. */
export type ClipName = Pick<PortableExportPayload['repositories'][number], 'color' | 'label'>

/**
 * The replay as it may leave the page: the names and colours of the redacted export, and numbered
 * weeks in place of dates. Undefined for dashboard files without a weekly series.
 */
export function clipSky(data: DashboardData, names: readonly ClipName[]): Sky | undefined {
  return buildSky(
    data.repositories.map((repository, index) => {
      const { color, label } = names[index]
      return {
        ...repository,
        key: String(index),
        displayName: label.length > 36 ? `${label.slice(0, 35)}…` : label,
        languageColor: color,
        isPrivate: false,
      }
    }),
    data.weekly.map((week, index) => ({ ...week, week: String(index + 1), label: `week ${index + 1}` })),
  )
}

/**
 * The replay of a visitor's own log: numbered weeks in place of dates, and either the folder names
 * or numbers in their place. With `hideNames` no name is left in the result.
 */
export function ownClipSky(sky: Sky, hideNames: boolean): Sky {
  return {
    ...sky,
    weeks: sky.weeks.map(({ total }, index) => ({ week: String(index + 1), label: `week ${index + 1}`, total })),
    lights: sky.lights.map((light, index) => ({
      ...light,
      key: String(index),
      name: hideNames ? `Folder ${index + 1}` : light.name.length > 36 ? `…${light.name.slice(-35)}` : light.name,
    })),
  }
}

/** The line under every frame, so that it stays true wherever the clip ends up. */
export function clipNote(data: DashboardData, payload: PortableExportPayload): string {
  if (payload.scope === 'public-demo' || data.meta.mode === 'demo') {
    return 'This is a sample: every project in it is invented.'
  }
  return payload.repositoryRedaction === 'all-aliases'
    ? 'Every project name is replaced by an invented one.'
    : 'Names of private projects are replaced by invented ones.'
}

/** Prepares the clip and returns a function that draws it at one moment, in weeks. */
export function createClip(context: CanvasRenderingContext2D, sky: Sky, note: string): (playhead: number) => void {
  const last = sky.weeks.length - 1
  const text = (value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    context.font = font
    context.fillStyle = color
    context.textAlign = align
    context.fillText(value, x, y)
  }
  const nameFont = `13px ${SANS}`
  const ringFont = `11.5px ${SANS}`
  const widthOf = (value: string, font: string) => {
    context.font = font
    return context.measureText(value).width
  }
  const headFont = `14px ${SANS}`
  const shorten = (title: string, room: number) => {
    let short = title
    while (short.length > 1 && widthOf(short, headFont) > room) short = `${short.slice(0, -2)}…`
    return short
  }
  const frame = {
    ...estimateFrame(sky),
    width: WIDTH,
    height: MAP_HEIGHT,
    names: Object.fromEntries(sky.lights.map(({ key, name }) => [key, widthOf(name, nameFont)])),
    rings: Object.fromEntries(RINGS.map(({ label }) => [label, widthOf(label, ringFont) + 12])),
  }
  const sides = chooseSides(sky, frame)
  const moments = skyMoments(sky)
  const across = (x: number) => ((x / SKY_EXTENT + 1) / 2) * WIDTH
  const down = (y: number) => MAP_TOP + ((y / SKY_EXTENT + 1) / 2) * MAP_HEIGHT
  const line = (points: ReadonlyArray<{ x: number; y: number }>) => {
    context.beginPath()
    points.forEach(({ x, y }, index) => {
      if (index === 0) context.moveTo(across(x), down(y))
      else context.lineTo(across(x), down(y))
    })
    context.stroke()
  }

  return (playhead) => {
    const week = Math.round(playhead)
    const before = Math.floor(playhead)
    context.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    context.globalAlpha = 1
    context.shadowBlur = 0
    context.textBaseline = 'middle'
    context.fillStyle = '#0a1621'
    context.fillRect(0, 0, WIDTH, CLIP_SIZE.height / SCALE)

    text('Where did the attention go?', EDGE, 34, `25px ${SERIF}`, '#f6f1e6')
    const counter = `Week ${week + 1} of ${last + 1}`
    const title = moments.findLast((moment) => moment.week <= playhead + 0.01)?.title ?? 'The window opens'
    text(counter, WIDTH - EDGE, 64, headFont, '#b9c6cf', 'right')
    text(shorten(title, WIDTH - EDGE * 2 - 12 - widthOf(counter, headFont)), EDGE, 64, headFont, '#f0be73')

    const room = labelsWithRoom(sky, frame, sides, playhead)
    context.lineWidth = 1
    context.strokeStyle = 'rgba(196, 216, 230, 0.17)'
    for (const { label, share } of RINGS) {
      const radius = radiusForShare(share)
      context.beginPath()
      context.ellipse(across(0), down(0), across(radius) - across(0), down(radius) - down(0), 0, 0, Math.PI * 2)
      context.stroke()
      if (!room.rings.has(label)) continue
      context.fillStyle = '#0a1621'
      context.fillRect(across(0) - frame.rings[label] / 2, down(radius) - 6, frame.rings[label], 12)
      text(label, across(0), down(radius), ringFont, '#93a7b6', 'center')
    }

    context.strokeStyle = 'rgb(248, 236, 212)'
    for (const [at, strength] of [[before, 1 - (playhead - before)], [before + 1, playhead - before]]) {
      context.globalAlpha = 0.5 * strength
      line(weekFigure(sky.lights, at, playhead))
    }

    const visible = sky.lights.flatMap((light, index) =>
      playhead > light.firstWeek - 1 ? [{ light, side: sides[index], ...lightPosition(light, playhead) }] : [],
    )
    context.lineWidth = 2.5
    context.lineCap = 'round'
    for (const { light } of visible) {
      context.strokeStyle = light.color
      TRAIL_STEPS.forEach((back, index) => {
        if (playhead - back < light.firstWeek) return
        context.globalAlpha = 0.55 * (1 - index / TRAIL_STEPS.length)
        line([lightPosition(light, playhead - (TRAIL_STEPS[index - 1] ?? 0)), lightPosition(light, playhead - back)])
      })
    }

    for (const { light, side, ...position } of visible) {
      const x = across(position.x)
      const y = down(position.y)
      const radius = lightSize(light, playhead, sky.peakCumulative) / 2
      const quiet = valueAt(light.shares, playhead) < 0.005
      context.globalAlpha = Math.min(1, playhead - (light.firstWeek - 1))
      const glow = context.createRadialGradient(x, y, 0, x, y, radius)
      glow.addColorStop(0, '#fffaf0')
      glow.addColorStop(0.18, '#fffaf0')
      glow.addColorStop(0.58, light.color)
      context.beginPath()
      context.arc(x, y, radius, 0, Math.PI * 2)
      context.fillStyle = quiet ? '#0a1621' : glow
      context.shadowColor = light.color
      context.shadowBlur = quiet ? 0 : radius * 2.5
      context.fill()
      context.shadowBlur = 0
      context.strokeStyle = light.color
      context.lineWidth = 1.5
      context.stroke()

      if (!room.names.has(light.key)) continue
      const color = quiet ? '#a5b4bf' : '#f6f1e6'
      const gap = radius + NAME_GAP
      if (side === 'right') text(light.name, x + gap, y, nameFont, color)
      else if (side === 'left') text(light.name, x - gap, y, nameFont, color, 'right')
      else {
        // The same slide as on the page, so that a name never leaves the picture.
        const left = (x / WIDTH) * (WIDTH - frame.names[light.key])
        text(light.name, left, side === 'below' ? y + gap + frame.line / 2 : y - gap - frame.line / 2, nameFont, color)
      }
    }
    context.globalAlpha = 1

    context.fillStyle = 'rgba(202, 219, 231, 0.2)'
    context.fillRect(EDGE, BAR_TOP, WIDTH - EDGE * 2, 2)
    context.fillStyle = '#f0be73'
    context.fillRect(EDGE, BAR_TOP, ((WIDTH - EDGE * 2) * playhead) / Math.max(1, last), 2)
    text(note, EDGE, 500, `12.5px ${SANS}`, '#b9c6cf')
    text('Developer Lens. Closer to the centre: more of that month’s work.', EDGE, 520, `12.5px ${SANS}`, '#93a5b2')
  }
}

/** The first film format this browser can write, if any. */
export function clipType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return undefined
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type))
}

/** Plays the clip once on the canvas and films it. It runs in real time and nothing is uploaded. */
export async function filmClip(
  canvas: HTMLCanvasElement,
  draw: (playhead: number) => void,
  last: number,
  type: string,
  signal: AbortSignal,
  onProgress: (part: number) => void,
): Promise<Blob> {
  const stream = canvas.captureStream(30)
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 })
  const parts: Blob[] = []
  let frame = 0
  let leave = () => {}
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const cancelled = () => reject(new DOMException('Recording cancelled.', 'AbortError'))
      // A hidden tab stops drawing, which would leave a frozen stretch in the film.
      const hidden = () => {
        if (document.hidden) reject(new Error('The recording stopped because this tab was hidden. Keep it in view and try again.'))
      }
      leave = () => {
        signal.removeEventListener('abort', cancelled)
        document.removeEventListener('visibilitychange', hidden)
      }
      signal.addEventListener('abort', cancelled)
      document.addEventListener('visibilitychange', hidden)
      let played = false
      recorder.ondataavailable = ({ data }) => parts.push(data)
      recorder.onerror = () => reject(new Error('This browser stopped the recording.'))
      recorder.onstop = () => {
        if (played && parts.some(({ size }) => size > 0)) resolve(new Blob(parts, { type: type.split(';')[0] }))
        else reject(new Error('This browser stopped the recording.'))
      }
      const total = HOLD_START_MS + PLAY_MS + HOLD_END_MS
      let startedAt: number | undefined
      const step = (now: number) => {
        startedAt ??= now
        const elapsed = now - startedAt
        draw(last * Math.max(0, Math.min(1, (elapsed - HOLD_START_MS) / PLAY_MS)))
        onProgress(Math.min(1, elapsed / total))
        if (elapsed < total) frame = window.requestAnimationFrame(step)
        else {
          played = true
          recorder.stop()
        }
      }
      draw(0)
      recorder.start()
      frame = window.requestAnimationFrame(step)
    })
  } finally {
    window.cancelAnimationFrame(frame)
    leave()
    if (recorder.state !== 'inactive') recorder.stop()
    for (const track of stream.getTracks()) track.stop()
  }
}
