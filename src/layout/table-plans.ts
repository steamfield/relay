/** Lays out tables or classes: tries the arrangements for its width in order, and takes the first that fits. */
import type { Geometry, View } from '../contract.js'
import { detach, noteGap, planNotes, stackAt, stackNotes, type WidePlan } from './attached.js'
import { verify } from './clearance.js'
import { LayoutError } from './error.js'
import type { Arrangement, Attempt } from './fit.js'
import { drawFold, foldedColumns } from './folded-classes.js'
import { byGroup } from './grouped-columns.js'
import { verifyWords } from './link-texts.js'
import { distancesAlong } from './marks.js'
import { ownGroup } from './nesting.js'
import type { MeasuredView } from './own-group.js'
import type { Placer } from './placer.js'
import { naturalTableWidth, rowsTableWidth, tableWidth } from './rows.js'
import { isAcross, placeTables, type Bounds } from './table-engine.js'
import { drawTables, slabsOf, withWords } from './tables.js'
import { byRank, shareOut, type Slab } from './three-columns.js'

type Direction = View['direction']
type Unfinished = Omit<Geometry, 'solves'>

/** One way to arrange tables. */
interface Plan {
  across: boolean
  /** Counts how often the engine runs. */
  solves: 0 | 1
  draw(): Unfinished | Promise<Unfinished>
}

/** Bounding a rank takes the engine seconds with more links than this, and then it seldom fits. */
const mostLinksToBound = 40
const usualBound = 4
/**
 * Links that pass tables in a group make it wider, so fewer tables in a rank can still fit. A published drawing can
 * take five runs of the engine, and with these a view never takes more.
 */
const groupBounds = [usualBound, 2]

/** The arrangements in the order a reader would want them. The direction an author wrote comes first. */
function plansFor(view: MeasuredView, width: number, notes: WidePlan, place: Placer): Plan[] {
  const { direction, anyDirection, groups, edges } = view
  const slabs = slabsOf(view)
  const inColumns = (columns: Slab[][], across: boolean): Plan =>
    ({ across, solves: 0, draw: () => drawTables(view, columns, width, notes) })
  const engine = (way: Direction, bounds?: Bounds): Plan =>
    ({ across: isAcross(way), solves: 1, draw: () => placeTables(view, width, way, notes, place, bounds) })
  const isFlat = !groups.length
  const grouped = isFlat || notes.stacks.size || notes.heights.size ? undefined : byGroup(view, slabs)
  // Without a direction to follow, tall columns of tables are worse than an arrangement that goes down.
  const isShort = grouped?.every((column) => column.reduce((sum, { h }) => sum + h, 0) <= width)
  const shared = isFlat ? [inColumns(shareOut(slabs, edges), !!anyDirection)]
    : grouped && (isShort || !anyDirection) ? [inColumns(grouped, true)] : []
  const fold = isFlat && anyDirection && view.type === 'class' && !notes.stacks.size && foldedColumns(view)
  if (fold) shared.unshift({ across: true, solves: 0, draw: () => drawFold(view, fold) })
  const upright = isAcross(direction) ? 'TB' : direction
  const hasGroupLinks = edges.some((edge) => ownGroup(groups, edge) !== undefined)
  // With one in a rank, a group that goes across still fits above a table beside it.
  const bounds = isFlat ? [usualBound] : hasGroupLinks ? groupBounds : [...groupBounds, 1]
  const down = [
    engine(upright),
    ...(hasGroupLinks ? [engine(upright, { isUnder: true })] : []),
    ...(edges.length > mostLinksToBound ? [] : bounds.map((bound) => engine(upright, { bound }))),
  ]
  if (anyDirection) return [...shared, ...down]
  // The columns go across, so they come last.
  if (!isAcross(direction)) return [...down, ...shared]
  const ranked = isFlat ? byRank(slabs, edges, direction === 'RL') : undefined
  const ahead = ranked ? inColumns(ranked, true) : engine(direction)
  return [ahead, ...shared, ...down]
}

/**
 * Measures the links of a drawing, and checks that nothing overlaps.
 *
 * @throws {LayoutError} When something does.
 */
export function finishTables(view: View, drawn: Unfinished, solves: number): Geometry {
  const routes = drawn.routes.map((route) => ({ ...route, distances: distancesAlong(route.points) }))
  const geometry = { ...drawn, solves, routes }
  verify(view, geometry, { onOwnLink: true })
  verifyWords(view, geometry)
  return geometry
}

/** What a drawing across was too wide by. Only a name that makes its table wider can be shortened. */
function attemptOf({ nodes }: MeasuredView, { width, boxes }: Geometry): Attempt {
  const parts = nodes.map((node) => {
    const { id, x } = boxes.find((box) => box.id === node.id)!
    const natural = naturalTableWidth(node)
    return { id, x, w: natural, natural, least: rowsTableWidth(node) }
  })
  return { width, parts, gap: 0, unlabeledGap: 0 }
}

/** An arrangement, or only what a drawing across was too wide by. */
type Found = Omit<Arrangement, 'geometry'> & { geometry?: Geometry }

/**
 * Lays out tables on a wide page.
 *
 * @returns The narrowest drawing when none fits, and none when no arrangement can draw this view.
 */
export async function layoutTables(authored: View, width: number, place: Placer): Promise<Found> {
  const { bare, notes } = detach(authored)
  // A free note in a namespace stays in the tree. The rest follow the drawing in source order.
  const free = bare.nodes.filter((node) => node.shape === 'note' && !node.group)
  const stack = free.length ? stackNotes(free.toReversed(), tableWidth) : undefined
  const view = withWords({ ...bare, nodes: bare.nodes.filter((node) => !free.includes(node)) })
  const planned = planNotes(notes, view.groups)
  let narrowest: Arrangement | undefined
  let sideways: Attempt | undefined
  let solves = 0
  for (const { across, draw, solves: more } of plansFor(view, width, planned, place)) {
    solves += more
    try {
      const drawn = await draw()
      if (stack) {
        const left = Math.min(...drawn.boxes.map((box) => box.x))
        drawn.boxes.push(...stackAt(stack, left, drawn.height + noteGap))
        drawn.height += noteGap + stack.h
        drawn.width = Math.max(drawn.width, left + stack.w)
      }
      const geometry = finishTables({ ...authored, edges: view.edges }, drawn, solves)
      if (geometry.width <= width) return { geometry, across, dense: false, sideways }
      if (across) sideways ??= attemptOf(view, geometry)
      if (!narrowest || geometry.width < narrowest.geometry.width) narrowest = { geometry, across, dense: false }
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
    }
  }
  return { ...(narrowest ?? { across: false, dense: false }), sideways }
}
