import { lightPosition, lightSize, radiusForShare, RINGS, SKY_EXTENT, valueAt, type Sky } from './attentionSky'

export type NameSide = 'below' | 'above' | 'right' | 'left'

/** What the names have to fit into, in pixels. Measured in a browser, estimated anywhere else. */
export interface SkyFrame {
  width: number
  height: number
  /** Width of each light's name, by light key. */
  names: Readonly<Record<string, number>>
  /** Width of each ring's label, by that label. */
  rings: Readonly<Record<string, number>>
  line: number
}

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

const SIDES: readonly NameSide[] = ['below', 'above', 'right', 'left']
/** Between a light and its own name; the stylesheet uses the same number. */
export const NAME_GAP = 5
const RING_LABEL_HEIGHT = 12
/** Kept free around every other light and name. */
const CLEAR = 2

/** The sky on a small phone, for the first drawing and for places that cannot measure text. */
export function estimateFrame(sky: Sky): SkyFrame {
  const width = 343
  return {
    width,
    height: 390,
    line: 15,
    names: Object.fromEntries(
      sky.lights.map((light) => [light.key, Math.min(width, light.name.length * 6.6 + (light.isPrivate ? 13 : 0))]),
    ),
    rings: Object.fromEntries(RINGS.map(({ label }) => [label, label.length * 6 + 12])),
  }
}

interface Placed {
  index: number
  share: number
  x: number
  y: number
  radius: number
}

function lightsAt(sky: Sky, frame: SkyFrame, playhead: number): Placed[] {
  return sky.lights
    .flatMap((light, index) => {
      if (playhead <= light.firstWeek - 1) return []
      const { x, y } = lightPosition(light, playhead)
      return [
        {
          index,
          share: valueAt(light.shares, playhead),
          x: ((x / SKY_EXTENT + 1) / 2) * frame.width,
          y: ((y / SKY_EXTENT + 1) / 2) * frame.height,
          radius: lightSize(light, playhead, sky.peakCumulative) / 2,
        },
      ]
    })
    .sort((a, b) => b.share - a.share || a.index - b.index)
}

function nameBox({ x, y, radius }: Placed, side: NameSide, width: number, frame: SkyFrame): Box {
  if (side === 'right' || side === 'left') {
    const left = side === 'right' ? x + radius + NAME_GAP : x - radius - NAME_GAP - width
    return { left, right: left + width, top: y - frame.line / 2, bottom: y + frame.line / 2 }
  }
  // Above and below, a name slides along its light so that it never leaves the drawing.
  const left = (x / frame.width) * (frame.width - width)
  const top = side === 'below' ? y + radius + NAME_GAP : y - radius - NAME_GAP - frame.line
  return { left, right: left + width, top, bottom: top + frame.line }
}

function touches(a: Box, b: Box): boolean {
  return (
    a.left < b.right + CLEAR &&
    b.left < a.right + CLEAR &&
    a.top < b.bottom + CLEAR &&
    b.top < a.bottom + CLEAR
  )
}

function covers(box: Box, light: Placed): boolean {
  const dx = Math.max(box.left - light.x, 0, light.x - box.right)
  const dy = Math.max(box.top - light.y, 0, light.y - box.bottom)
  return Math.hypot(dx, dy) < light.radius + CLEAR
}

/**
 * The names that have room at one moment, by light key. The chosen light speaks first, then the
 * larger share; a name that would touch another light or name is left out until there is room. The
 * ring labels take what is left.
 */
export function labelsWithRoom(
  sky: Sky,
  frame: SkyFrame,
  sides: readonly NameSide[],
  playhead: number,
  chosen?: string,
): { names: Set<string>; rings: Set<string> } {
  const lights = lightsAt(sky, frame, playhead)
  const isChosen = ({ index }: Placed) => sky.lights[index].key === chosen
  const shown: Box[] = []
  const names = new Set<string>()
  for (const light of [...lights.filter(isChosen), ...lights.filter((entry) => !isChosen(entry))]) {
    const { key } = sky.lights[light.index]
    const box = nameBox(light, sides[light.index], frame.names[key] ?? 0, frame)
    const hasRoom =
      box.left >= -0.5 &&
      box.right <= frame.width + 0.5 &&
      box.top >= -0.5 &&
      box.bottom <= frame.height + 0.5 &&
      !lights.some((other) => other !== light && covers(box, other)) &&
      !shown.some((other) => touches(box, other))
    if (hasRoom) {
      shown.push(box)
      names.add(key)
    }
  }
  const rings = new Set<string>()
  for (const { share, label } of RINGS) {
    const half = (frame.rings[label] ?? 0) / 2
    const middle = ((radiusForShare(share) / SKY_EXTENT + 1) / 2) * frame.height
    const box = {
      left: frame.width / 2 - half,
      right: frame.width / 2 + half,
      top: middle - RING_LABEL_HEIGHT / 2,
      bottom: middle + RING_LABEL_HEIGHT / 2,
    }
    if (!lights.some((light) => covers(box, light)) && !shown.some((other) => touches(box, other))) {
      rings.add(label)
    }
  }
  return { names, rings }
}

/**
 * One side per light for the whole window, so no name jumps during play: the sides that keep the
 * most names on screen, with the resting last week counted above all others.
 */
export function chooseSides(sky: Sky, frame: SkyFrame): NameSide[] {
  const last = sky.weeks.length - 1
  const sides: NameSide[] = sky.lights.map(() => 'below')
  const named = () => {
    let total = labelsWithRoom(sky, frame, sides, last).names.size * sky.weeks.length
    for (let week = 0; week < last; week += 1) total += labelsWithRoom(sky, frame, sides, week).names.size
    return total
  }
  let most = named()
  // ponytail: three greedy passes, not a full search; enough for the 12 lights that are ever drawn.
  for (let pass = 0; pass < 3; pass += 1) {
    for (let index = 0; index < sides.length; index += 1) {
      let best = sides[index]
      for (const side of SIDES) {
        sides[index] = side
        const total = named()
        if (total > most) {
          most = total
          best = side
        }
      }
      sides[index] = best
    }
  }
  return sides
}
