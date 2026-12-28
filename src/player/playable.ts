/** The types of diagram this page can play. Every page can play a flowchart, and loads the others when it has one. */
import { failure, success, type Diagram, type DiagramType, type Result } from '../contract.js'
import type { Facts, Transfer } from '../contract.js'
import { flowchartScene, sceneDecoder, sceneRule, type SceneType } from '../payload/scene.js'
import { summary } from '../render/summary.js'
import type { Frame } from '../story/index.js'
import type { Explorer } from '../explorer/index.js'
import type { focusView } from './draw.js'
import type { Motion } from './motion.js'
import { flowchart, type Draw } from '../render/drawing.js'
import type { Prints } from '../render/look.js'
import { lookValues, type PrintName } from '../theme/look.js'
import { loadPrint, printLoaders } from './prints.js'

/** What it takes to play one type. */
export interface Playable {
  draw: Draw
  scene: SceneType
  /**
   * Shows only the current step on a phone, and says what the button under it does.
   *
   * @param crop - How a flowchart does it.
   */
  focus?: (scene: Diagram, frame: Frame, svg: SVGSVGElement, full: boolean, crop: typeof focusView) => string
  follow?: (scene: Diagram, map: HTMLElement) => ((frame: Frame, svg: SVGSVGElement) => void) | undefined
  motion?: Motion
  /** The words under the caption, as HTML. In a state diagram only the frame says where something is. */
  summary?: (scene: Diagram, facts: Facts, frame: Frame) => string
  /** `event` is the whole line of a move, for a type where nothing is delivered. */
  message?: (scene: Diagram, transfer: Transfer, before: Facts) => { event?: string; label: string; waiting?: string }
}

/** The explorer mounted on each root of connected diagrams, for code that opens a view from outside it. */
export const sessions = new WeakMap<HTMLElement, Pick<Explorer, 'open' | 'current' | 'player'>>()
/** Adds behavior to a figure that never plays, and returns how to take it away. */
export type Still = (figure: HTMLElement) => () => void
/** What the stills of each type get, by the type a page writes. A page has it only once it's loaded. */
export const stills: Record<string, Still> = Object.create(null)
/** Adds a still's behavior for a host that already has its code. */
export function registerStill(type: DiagramType, still: Still) {
  stills[type] = still
}

const playable: Record<string, Playable> = { flowchart: { draw: flowchart, scene: flowchartScene, summary } }
/**
 * ER and class diagrams and pictures never play, so there is nothing to load for them. A Gantt chart doesn't
 * either, but its code adds to the still.
 */
const loaders: Record<Exclude<DiagramType, 'flowchart' | 'er' | 'class' | 'picture'>, () => Promise<void>> = {
  sequence: async () => { playable.sequence ??= (await import('./sequence.js')).sequence },
  state: async () => { playable.state ??= (await import('./state.js')).state },
  gantt: async () => { stills.gantt ??= (await import('./gantt.js')).gantt(sessions) },
}

/** Adds a type for a host that already has its code, such as a reader that also compiles. */
export function register(type: DiagramType, parts: Playable) {
  playable[type] = parts
}

/** The loaded behavior for a validated scene. */
export const playerFor = (scene: Diagram) => playable[scene.type ?? 'flowchart']

/** What this page can draw besides Relay's own look. */
export const prints: Prints = { print: {} }

/** How to draw each type this page can play. */
export const drawings = (): Record<string, Draw> =>
  Object.fromEntries(Object.entries(playable).map(([type, { draw }]) => [type, draw]))

/** Whether this page has the code that plays a figure. Without it the figure stays a still. */
export const canPlay = (figure: HTMLElement) => Object.hasOwn(playable, figure.dataset.type ?? 'flowchart')

/** Whether this page has the print of a figure that passed `isMarked`. Without it the figure stays a still too. */
export const canDraw = ({ dataset: { print } }: HTMLElement) => !print || Object.hasOwn(prints.print, print)

/** Whether the attributes of a figure have values Relay knows. */
export const isMarked = ({ dataset: { metrics, mode, print } }: HTMLElement) =>
  metrics === 'system-1' &&
  ['dark', 'light', 'auto'].includes(mode!) &&
  (print === undefined || (lookValues.print as readonly string[]).includes(print))

/** Whether a figure asks for the code that its own data needs. */
export const asksFor = ({ dataset }: HTMLElement, { type, look }: Diagram) =>
  dataset.type === type && dataset.print === look?.print

/** Reads the data of a figure that `canPlay`. */
export function decodeScene(text: unknown, metrics: unknown): Result<Diagram> {
  const scenes = Object.fromEntries(Object.entries(playable).map(([type, { scene }]) => [type, scene]))
  return sceneDecoder(sceneRule(scenes))(text, metrics)
}

/**
 * Loads the code that plays the diagrams in an element, and the prints of their themes. Await it before mounting
 * them. An article with only flowcharts in Relay's own look loads nothing. A figure whose code doesn't load stays a
 * still, with its text version, and the others still play.
 *
 * @param container - The article, or a figure or a section of connected figures.
 */
export async function loadPlayers(container: Element): Promise<Result<void>> {
  const figures = [container, ...container.querySelectorAll('figure.relay-figure:is([data-type],[data-print])')]
  const failed: { does: string; cause: unknown }[] = []
  async function loadWanted(attribute: string, name: string, does: string, load: () => Promise<void>) {
    if (!figures.some((figure) => figure.getAttribute(attribute) === name)) return
    try {
      await load()
    } catch (cause) {
      failed.push({ does, cause })
    }
  }
  await Promise.all([
    ...Object.entries(loaders).map(([type, load]) => loadWanted('data-type', type, `plays a ${type} diagram`, load)),
    ...(Object.keys(printLoaders) as PrintName[]).map((name) =>
      loadWanted('data-print', name, `draws the ${name} print`, () => loadPrint(name, prints))),
  ])
  if (!failed.length) return success(undefined)
  return failure(
    'E_RUNTIME',
    `Could not load the code that ${failed.map(({ does }) => does).join(' or ')}.`,
    'Check that the page serves every file of its bundle. The drawings stay readable without it.',
    { cause: failed[0].cause },
  )
}
