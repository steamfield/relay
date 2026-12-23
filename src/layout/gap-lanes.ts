/** Gives the links in the gap beside a column their upright stretches, side by side with room between them. */

/** A link's way through one gap. It ends at the right of the gap, or at the left again within a column. */
export interface Crossing {
  key: number
  from: number
  to: number
  /** Both ends are at the left. */
  returns?: boolean
}

/** From one upright stretch to the end of another one on the same line. */
const lineGap = 10

const lowest = ({ from, to }: Crossing) => Math.max(from, to)
const highest = ({ from, to }: Crossing) => Math.min(from, to)
const isLevel = ({ from, to, returns }: Crossing) => from === to && !returns

/** Puts each link in the first lane with room for it. */
function fill(crossings: Crossing[]) {
  const lanes: Crossing[][] = []
  for (const crossing of crossings) {
    const isFree = (lane: Crossing[]) =>
      lane.every((other) => lowest(other) + lineGap <= highest(crossing) || lowest(crossing) + lineGap <= highest(other))
    const lane = lanes.find(isFree)
    if (lane) lane.push(crossing)
    else lanes.push([crossing])
  }
  return lanes
}

/** How many links cross each other when the lanes stand in this order. */
function countCrossed(lanes: Crossing[][], level: Crossing[]) {
  const placed = lanes.flatMap((lane, x) => lane.map((crossing) => ({ ...crossing, x })))
  const all = [...placed, ...level.map((crossing) => ({ ...crossing, x: Infinity }))]
  let count = 0
  for (const upright of placed) {
    const passes = (y: number) => highest(upright) < y && y < lowest(upright)
    for (const other of all) {
      if (other.key === upright.key) continue
      if (other.x > upright.x && passes(other.from)) count++
      if (other.returns ? other.x > upright.x && passes(other.to) : other.x < upright.x && passes(other.to)) count++
    }
  }
  return count
}

/** Finds the lanes of a gap from left to right. It takes as few as it can, and then the order with fewest crossings. */
function lanesIn(crossings: Crossing[]): Crossing[][] {
  const bent = crossings.filter((crossing) => !isLevel(crossing))
  const level = crossings.filter(isLevel)
  let lanes = fill(bent.toSorted((a, b) => highest(a) - highest(b)))
  let least = countCrossed(lanes, level)
  for (let isBetter = true; isBetter;) {
    isBetter = false
    for (let i = 0; i < lanes.length; i++)
      for (let j = i + 1; j < lanes.length; j++) {
        const swapped = lanes.with(i, lanes[j]).with(j, lanes[i])
        const count = countCrossed(swapped, level)
        if (count < least) [lanes, least, isBetter] = [swapped, count, true]
      }
  }
  return lanes
}

/** Something at a side of the gap that upright stretches pass at a distance, such as the words at a table. */
export interface Block {
  top: number
  bottom: number
  /** How far it goes into the gap, with the distance to keep. */
  reach: number
}

/** From an upright stretch to a table it passes, where nothing else is. */
const besideTable = 14

/**
 * Places the upright stretches as far left as what they pass allows.
 *
 * @param pitch - Between two of them.
 * @returns How far each is from the start of the gap, and how wide the gap has to be for them.
 */
export function squeeze(crossings: Crossing[], left: Block[], right: Block[], pitch: number) {
  const xs = new Map<number, number>()
  const placed: Crossing[] = []
  let w = 0
  const reachIn = (blocks: Block[], crossing: Crossing) => Math.max(besideTable, ...blocks
    .filter(({ top, bottom }) => top < lowest(crossing) && highest(crossing) < bottom)
    .map(({ reach }) => reach))
  for (const crossing of lanesIn(crossings).flat()) {
    const beside = placed.filter((other) =>
      highest(other) < lowest(crossing) + lineGap && highest(crossing) < lowest(other) + lineGap)
    const x = Math.max(reachIn(left, crossing), ...beside.map(({ key }) => xs.get(key)! + pitch))
    xs.set(crossing.key, x)
    placed.push(crossing)
    w = Math.max(w, x + reachIn(right, crossing))
  }
  return { xs, w }
}
