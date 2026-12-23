/** Gives every link its height on the sides of the tables it joins, level from one to the other where it can be. */
import { wordPitch } from './end-words.js'
import { grid, phaseOf, snapDown, snapUp, toFirstPort, type Run, type Stacks } from './table-stacks.js'

/** From the last link on a side to the bottom of the table. */
const underLastPort = 10
/** The same when the link's text stands under it at the table, and what each further line adds to that. */
const underText = 30
/** Between two links on a side, with words above each. */
const pitch = Math.ceil(wordPitch / grid) * grid

type Face = 'left' | 'right'
/** One end of a link at the side of a table. */
export interface Port {
  table: string
  run: Run
  y: number
}
/** The ends of the links on one side of a table, from the top down. */
interface Side {
  top: number
  h: number
  phase: number
  ports: Port[]
  settled: Set<Port>
}

/** How much taller the text under a link is than one line, for the links that have it there. */
export type TextUnder = Map<number, number>

/** The room from one link down to the next, or to the bottom of the table. */
function roomUnder({ run, table }: Port, under: TextUnder, isLast: boolean) {
  const rise = table === run.left ? under.get(run.i) : undefined
  if (rise === undefined) return isLast ? underLastPort : pitch
  return isLast ? underText + rise : Math.ceil((underText + rise + toFirstPort) / grid) * grid
}

/** What finding a place on the grid can cost under the top of a table, and once more next to a level link. */
const [firstStep, step] = [grid / 2, grid]

/** The least height of a table with these links on one side. */
function sideHeight(ports: Port[], under: TextUnder) {
  if (!ports.length) return 0
  const rooms = ports.reduce((sum, port, i) => sum + roomUnder(port, under, i === ports.length - 1), 0)
  return toFirstPort + firstStep + rooms + (ports.length > 1 ? step : 0)
}

/** Lists the ends on each side of each table. A link within a column has both ends on the right. */
function portsOf(runs: Run[]) {
  const sides = new Map<string, Port[]>()
  const all = runs.map((run) => {
    const { left, right, columns } = run
    const add = (table: string, face: Face) => {
      const key = face + ' ' + table
      const port = { table, run, y: 0 }
      sides.set(key, [...(sides.get(key) ?? []), port])
      return port
    }
    return { run, start: add(left, 'right'), end: add(right, columns[0] === columns[1] ? 'right' : 'left') }
  })
  return { sides, all }
}

/** How high a table has to be for its links. */
export function portHeight(id: string, runs: Run[], under: TextUnder): number {
  const { sides } = portsOf(runs)
  return Math.max(...(['left', 'right'] as const).map((face) => sideHeight(sides.get(face + ' ' + id) ?? [], under)))
}

/**
 * The heights a link can still have, with room for the ones between it and those that are settled.
 *
 * @param isOnGrid - The link itself goes on the grid, so the ones after it lose nothing.
 */
function rangeOf({ top, h, ports, settled }: Side, port: Port, under: TextUnder, isOnGrid = false) {
  const place = ports.indexOf(port)
  const room = (i: number) => roomUnder(ports[i], under, i === ports.length - 1)
  let least = top + toFirstPort
  let [from, lost] = [0, place ? firstStep : 0]
  for (let i = 0; i < place; i++)
    if (settled.has(ports[i])) [least, from, lost] = [ports[i].y, i, i < place - 1 ? step : 0]
  for (let i = from; i < place; i++) least += room(i)
  let most = top + h - room(ports.length - 1)
  let to = ports.length - 1
  const next = ports.findIndex((other, i) => i > place && settled.has(other))
  if (next > 0) [most, to] = [ports[next].y, next]
  const hasBetween = next > 0 ? next > place + 1 : place < to
  for (let i = place; i < to; i++) most -= room(i)
  return { least: least + lost, most: most - (hasBetween && !isOnGrid ? step : 0) }
}

/** Both ends of a link, and the height where it passes the middle column if it does. */
export interface Joined {
  run: Run
  start: Port
  end: Port
  line?: number
}

/**
 * Places every end. A link is level when the heights of both of its tables allow it, and the others keep to a grid
 * that differs from column to column, so that no two of them share a line in a gap.
 */
export function placePorts(
  runs: Run[],
  { tops, lines }: Stacks,
  heights: Map<string, number>,
  under: TextUnder,
): Joined[] {
  const { sides, all } = portsOf(runs)
  const middle = (id: string) => tops.get(id)! + heights.get(id)! / 2
  const other = ({ table, run }: Port) => (table === run.left ? run.right : run.left)
  const targetOf = (port: Port) => lines.get(port.run.i) ?? middle(other(port))
  const sideOf = new Map<Port, Side>()
  for (const ports of sides.values()) {
    // Two links between the same tables keep their order at both ends.
    ports.sort((a, b) => targetOf(a) - targetOf(b) || a.run.i - b.run.i)
    const [{ table, run }] = ports
    const column = table === run.left ? run.columns[0] : run.columns[1]
    const side = { top: tops.get(table)!, h: heights.get(table)!, phase: phaseOf(column), ports, settled: new Set<Port>() }
    for (const port of ports) sideOf.set(port, side)
  }
  function settle(port: Port, y: number) {
    port.y = y
    sideOf.get(port)!.settled.add(port)
  }
  /** Gives both ends the same height, or one end the height of the line in the middle column. */
  function level(ports: Port[], wish: number) {
    const ranges = ports.map((port) => rangeOf(sideOf.get(port)!, port, under))
    const least = Math.max(...ranges.map((range) => range.least))
    const most = Math.min(...ranges.map((range) => range.most))
    if (least > most) return
    const y = Math.min(Math.max(Math.round(wish), least), most)
    for (const port of ports) settle(port, y)
  }
  for (const { run, start, end } of all) {
    const line = lines.get(run.i)
    if (run.columns[0] === run.columns[1]) continue
    if (line === undefined) level([start, end], (middle(run.left) + middle(run.right)) / 2)
    else for (const port of [start, end]) {
      const { least, most } = rangeOf(sideOf.get(port)!, port, under)
      if (least <= line && line <= most) settle(port, line)
    }
  }
  for (const side of new Set(sideOf.values()))
    for (const port of side.ports) {
      if (side.settled.has(port)) continue
      const { least, most } = rangeOf(side, port, under, true)
      const wish = snapUp(targetOf(port) - grid / 2, side.phase)
      settle(port, Math.min(Math.max(wish, snapUp(least, side.phase)), snapDown(most, side.phase)))
    }
  return all.map((joined) => ({ ...joined, line: lines.get(joined.run.i) }))
}
