/** Translates groups in groups to ELK's layered model, with ports on the groups that links end on. */
import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs/lib/elk-api.js'
import type { Box, Edge, Group, View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import { groupStyle, headingWidth, ownGroupLinks, type GroupStyle } from './nesting.js'
import { spreadLinks, type MeasuredEdge, type MeasuredView } from './own-group.js'

type Options = Record<string, string>

/** What the engine is asked to do, beside the graph itself. */
interface TreePolicy {
  /** The drawing reads across. */
  across: boolean
  /** Nothing plays, so link text needs no room for a message. */
  plain: boolean
  /** Leave the left of each group free for its heading. */
  reserve?: boolean
  /** For the whole drawing. */
  options: Options
  /** What the marks of a state diagram need. */
  structure?: StructurePolicy
}

/** Where a link meets a mark: on the way ahead, on the way back, or on one of the two sides between them. */
export type Tip = 'ahead' | 'behind' | 'right' | 'left'

/** How the engine places a state diagram, whose marks are met at their tips. */
export interface StructurePolicy {
  /** The way the whole drawing goes. Nothing is turned over afterwards. */
  direction: View['direction']
  /** For the whole drawing, beside the usual ones. */
  options: Options
  /** Between two ranks, inside groups too. */
  gap: number
  /** Where a link meets a mark. Nothing for any other part, which links meet at the usual sides. */
  tipOf(edge: Edge, end: 'from' | 'to'): Tip | undefined
  /** The links into or out of this part share one place on it. */
  isShared(id: string): boolean
  /** What the engine needs to know about one part. */
  partOptions(id: string): Options
  /** The size of a link's text along and across the flow, in the engine's own terms. */
  textSize(edge: MeasuredEdge, across: boolean): { width: number; height: number } | undefined
}

/** The sides that links leave and arrive at, by the way a graph reads. */
const portSides = {
  RIGHT: ['EAST', 'WEST'],
  LEFT: ['WEST', 'EAST'],
  DOWN: ['SOUTH', 'NORTH'],
  UP: ['NORTH', 'SOUTH'],
} as const
export type Reading = keyof typeof portSides
/** How each direction reads when nothing is turned over afterwards. */
const readings = { LR: 'RIGHT', RL: 'LEFT', TB: 'DOWN', BT: 'UP' } as const

/** The sides of a mark between the way ahead and the way back. */
const tipSides = (reading: Reading, tip: Tip) => {
  const [ahead, behind] = portSides[reading]
  const [right, left] = reading === 'RIGHT' || reading === 'LEFT' ? ['SOUTH', 'NORTH'] : ['EAST', 'WEST']
  return { ahead, behind, right, left }[tip]
}

/**
 * Inside a group the columns are closer than outside, with room for the marks at both ends of a link. A group
 * takes none of the drawing's spacing by itself, and refuses the strategies that order the whole drawing.
 */
const groupSpacing: Options = {
  'elk.spacing.nodeNode': '18',
  'elk.spacing.edgeNode': '14',
  'elk.spacing.edgeEdge': '12',
  'elk.spacing.portPort': '16',
  'elk.spacing.nodeSelfLoop': '22',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
  'elk.layered.spacing.nodeNodeBetweenLayers': '44',
  'elk.layered.spacing.edgeNodeBetweenLayers': '16',
}

/** Tells whether a link goes through the outline of a group, instead of ending on it or staying on one side. */
function crosses(groups: Group[], group: Group, { from, to }: Edge): boolean {
  const inside = (end: string) => groupsAround(groups, end).includes(group.id)
  return inside(from) !== inside(to) && from !== group.id && to !== group.id
}

/** The groups that are laid out by themselves, because they have a direction that no link's crossing undoes. */
function groupsApart({ groups, edges }: Pick<View, 'groups' | 'edges'>): Map<string, Group> {
  return new Map(
    groups
      .filter((group) => group.direction && !edges.some((edge) => crosses(groups, group, edge)))
      .map((group) => [group.id, group]),
  )
}

/**
 * The way the engine draws a direction. A drawing for RL or BT is laid out the usual way and turned over at the
 * end, so a group with its own direction is turned over beforehand.
 */
function readingOf(direction: View['direction'], view: View, across: boolean): Reading {
  const [ahead, back] = ['LR', 'RL'].includes(direction) ? (['RIGHT', 'LEFT'] as const) : (['DOWN', 'UP'] as const)
  const turned = ahead === 'RIGHT' ? view.direction === 'RL' && across : view.direction === 'BT'
  return ['LR', 'TB'].includes(direction) === turned ? back : ahead
}

/** Tells whether links meet a part or a group at its left and right. */
export function readsAcross(view: View, across: boolean): (id: string) => boolean {
  const apart = groupsApart(view)
  return (id) => {
    const own = groupsAround(view.groups, id).find((around) => apart.has(around))
    return own === undefined ? across : ['LR', 'RL'].includes(apart.get(own)!.direction!)
  }
}

/**
 * Everything the engine needs to know about one group itself. The engine ignores a least size here, so a heading
 * that is wider than what the group holds gets its room from both sides.
 *
 * @param content - How wide the widest thing in the group is.
 * @param entered - A link comes in from above. It is usually in the middle, with the heading on its left.
 */
function groupOptions(group: Group, style: GroupStyle, content: number, entered: boolean, reserve?: boolean) {
  const heading = headingWidth(group, style) + 24
  const missing = Math.max(0, (entered ? 2 * heading : heading) - content)
  const right = Math.max(style.side, Math.ceil(missing / 2))
  const left = reserve ? Math.max(right, heading) : right
  return {
    width: left + content + right,
    layoutOptions: {
      ...groupSpacing,
      'elk.padding': `[top=${style.top},left=${left},bottom=${style.side},right=${right}]`,
    },
  }
}

/**
 * Room for the text of links between a group and something inside it: below, and on both sides when one part
 * has several.
 */
function withRoomForOwn(options: Options, group: Group, { groups, edges }: MeasuredView, own: Set<string>) {
  const ending = edges.filter(({ id, from, to }) => own.has(id) && [from, to].includes(group.id))
  const texts = ending.map(({ text }) => text)
  const rise = Math.max(-1, ...texts.map((text) => (text ? text.rise : -1)))
  if (rise < 0) return options
  const spread = [...spreadLinks(groups, ending)]
  const beside = Math.max(0, ...spread.map(({ text }) => (text ? text.w + 36 : 0)))
  const padding = options['elk.padding']
    .replace(/bottom=\d+/, 'bottom=' + (44 + rise))
    .replace(/(left|right)=(\d+)/g, (_, side, room) => side + '=' + Math.max(room, beside))
  return { ...options, 'elk.padding': padding }
}

/** Gives every link that passes `belongs` a port at both ends. A link keeps its place in the view as its ID. */
function connect(
  edges: MeasuredEdge[],
  belongs: (edge: Edge) => boolean,
  reading: Reading,
  { plain, structure }: TreePolicy,
) {
  const ports = new Map<string, ElkPort[]>()
  function port(owner: string, id: string, side: string) {
    if (!ports.has(owner)) ports.set(owner, [])
    const taken = ports.get(owner)!
    const isThere = ({ layoutOptions }: ElkPort) => layoutOptions!['elk.port.side'] === side
    const shared = structure?.isShared(owner) && taken.find(isThere)
    if (shared) return shared.id
    taken.push({ id, width: 0, height: 0, layoutOptions: { 'elk.port.side': side } })
    return id
  }
  const [out, into] = portSides[reading]
  const links = edges.flatMap((edge, i): ElkExtendedEdge[] => {
    if (!belongs(edge)) return []
    const { from, to, label, text } = edge
    const loop = from === to
    const height = text && text.rise ? 20 + text.rise : plain ? 2 : 20
    const [start, end] = [structure?.tipOf(edge, 'from'), structure?.tipOf(edge, 'to')]
    const across = reading === 'RIGHT' || reading === 'LEFT'
    const size = structure ? structure.textSize(edge, across) : text && { width: text.w + 6, height }
    // Beside a state the way ahead is taken, so a link back to itself turns above it.
    const turn = structure && across ? 'NORTH' : 'EAST'
    return [
      {
        id: 'e' + i,
        sources: [port(from, 'out' + i, start ? tipSides(reading, start) : loop ? turn : out)],
        targets: [port(to, 'in' + i, end ? tipSides(reading, end) : loop ? turn : into)],
        labels: size ? [{ text: label, ...size }] : [],
      },
    ]
  })
  return { links, ports }
}

const fixedSides = { 'elk.portConstraints': 'FIXED_SIDE' }
const noPadding = { 'elk.padding': '[top=0,left=0,bottom=0,right=0]' }

/**
 * Builds the graph of a view with groups in groups and has it placed. A group with its own direction is placed
 * first, by itself, and stands in the rest as a part of that size.
 *
 * @param place - Runs the engine on one graph.
 */
export async function solveTree(
  view: MeasuredView,
  boxes: Box[],
  policy: TreePolicy,
  place: (graph: ElkNode) => Promise<ElkNode>,
): Promise<ElkNode> {
  const { groups, edges } = view
  const style = groupStyle(view, false)
  const own = ownGroupLinks(view)
  const apart = groupsApart(view)
  const index = new Map([
    ...boxes.map(({ id }, i) => [id, 'n' + i] as const),
    ...groups.map(({ id }, i) => [id, 'g' + i] as const),
  ])
  const order = new Map(boxes.map(({ id }, i) => [id, i]))
  const places = new Map([...index].map(([id, name]) =>
    [name, Math.min(...partsWithin(groups, id).map((part) => order.get(part)!))] as const))
  /** The nearest group around something that is laid out by itself. */
  const scopeOf = (id: string) => groupsAround(groups, id).find((around) => apart.has(around))

  /** Places what is in one scope: the whole drawing, or a group with its own direction. */
  async function placeScope(scope: Group | undefined): Promise<ElkNode> {
    const reading = policy.structure
      ? readings[scope?.direction ?? policy.structure.direction]
      : scope ? readingOf(scope.direction!, view, policy.across) : policy.across ? 'RIGHT' : 'DOWN'
    const inScope = ({ id, from }: Edge) => !own.has(id) && scopeOf(from) === scope?.id
    const { links, ports } = connect(edges, inScope, reading, policy)
    /** The least that each group will take. */
    const widths = new Map<string, number>()
    const finished = new Map<string, Pick<ElkNode, 'children' | 'edges'>>()
    const part = ({ id, w, h }: Box): ElkNode => ({
      id: index.get(id)!, width: w, height: h, ports: ports.get(id) ?? [],
      layoutOptions: { ...fixedSides, ...policy.structure?.partOptions(id) },
    })
    async function cluster(group: Group): Promise<ElkNode> {
      const id = index.get(group.id)!
      const upright = reading === 'DOWN' || reading === 'UP'
      // A state diagram's own links often end on a composite state, right where its heading would be.
      const endsHere = (edge: Edge) => !!policy.structure && edge.to === group.id
      const entered = upright && edges.some((edge) => crosses(groups, group, edge) || endsHere(edge))
      if (group !== scope && apart.has(group.id)) {
        const alone = await placeScope(group)
        const [{ width, height, children }] = alone.children!
        finished.set(id, { children, edges: alone.edges })
        return { id, width, height, ports: ports.get(group.id) ?? [], layoutOptions: fixedSides }
      }
      const children = await contents(group)
      const content = Math.max(...children.map((child) => widths.get(child.id) ?? child.width!))
      const { width, layoutOptions } = groupOptions(group, style, content, entered, policy.reserve)
      widths.set(id, width)
      return {
        id,
        children,
        ports: group === scope ? [] : (ports.get(group.id) ?? []),
        layoutOptions: {
          ...withRoomForOwn(layoutOptions, group, view, own),
          ...(policy.structure && { 'elk.layered.spacing.nodeNodeBetweenLayers': String(policy.structure.gap) }),
        },
      }
    }
    async function contents(around: Group | undefined): Promise<ElkNode[]> {
      const inner = []
      for (const group of groups) if (group.parent === around?.id) inner.push(await cluster(group))
      const parts = boxes.filter(({ id }) =>
        around ? around.nodes.includes(id) : !groups.some(({ nodes }) => nodes.includes(id)))
      const children = [...inner, ...parts.map(part)]
      if (!policy.structure) return children
      // The engine turns the links that go back in this order, so a group stands where its first part does.
      const place = (child: ElkNode) => places.get(child.id)!
      return children.sort((a, b) => place(a) - place(b))
    }
    const children = scope ? [await cluster(scope)] : await contents(undefined)
    const options = { ...policy.options, ...policy.structure?.options }
    const layoutOptions = { ...options, 'elk.direction': reading, ...(scope && noPadding) }
    const id = scope ? 'scope-' + index.get(scope.id) : 'diagram'
    const placed = await place({ id, children, edges: links, layoutOptions })
    graft(placed, finished)
    return placed
  }

  return placeScope(undefined)
}

/** Puts what was placed by itself back into the group that stood for it. */
function graft(node: ElkNode, finished: Map<string, Pick<ElkNode, 'children' | 'edges'>>) {
  for (const child of node.children ?? []) {
    if (finished.has(child.id)) Object.assign(child, finished.get(child.id))
    else graft(child, finished)
  }
}
