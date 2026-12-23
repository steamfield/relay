/** The types of diagram this page can play. Every page can play a flowchart, and loads the others when it has one. */
import { failure, success, type Diagram, type DiagramType, type Result } from '../contract.js'
import type { Facts, Transfer } from '../contract.js'
import { flowchartScene, sceneDecoder, sceneRule, type SceneType } from '../payload/scene.js'
import { summary } from '../render/summary.js'
import type { Frame } from '../story/index.js'
import type { Motion } from './motion.js'
import { flowchart, type Draw } from '../render/drawing.js'

/** What it takes to play one type. */
export interface Playable {
  draw: Draw
  scene: SceneType
  focus?: (scene: Diagram, frame: Frame, svg: SVGSVGElement, full: boolean) => string
  follow?: (scene: Diagram, map: HTMLElement) => ((frame: Frame, svg: SVGSVGElement) => void) | undefined
  motion?: Motion
  /** The words under the caption, as HTML. In a state diagram only the frame says where something is. */
  summary?: (scene: Diagram, facts: Facts, frame: Frame) => string
  message?: (scene: Diagram, transfer: Transfer, before: Facts) => { label: string; waiting?: string }
}

const playable: Record<string, Playable> = { flowchart: { draw: flowchart, scene: flowchartScene, summary } }
/** An ER diagram never plays, so there is nothing to load for one. */
const loaders: Record<Exclude<DiagramType, 'flowchart' | 'er'>, () => Promise<Playable>> = {
  sequence: async () => (await import('./sequence.js')).sequence,
  state: async () => (await import('./state.js')).state,
}

/** Adds a type for a host that already has its code, such as a reader that also compiles. */
export function register(type: DiagramType, parts: Playable) {
  playable[type] = parts
}

/** The loaded behavior for a validated scene. */
export const playerFor = (scene: Diagram) => playable[scene.type ?? 'flowchart']

/** How to draw each type this page can play. */
export const drawings = (): Record<string, Draw> =>
  Object.fromEntries(Object.entries(playable).map(([type, { draw }]) => [type, draw]))

/** Whether this page has the code that plays a figure. Without it the figure stays a still. */
export const canPlay = (figure: HTMLElement) => Object.hasOwn(playable, figure.dataset.type ?? 'flowchart')

/** Reads the data of a figure that `canPlay`. */
export function decodeScene(text: unknown, metrics: unknown): Result<Diagram> {
  const scenes = Object.fromEntries(Object.entries(playable).map(([type, { scene }]) => [type, scene]))
  return sceneDecoder(sceneRule(scenes))(text, metrics)
}

/**
 * Loads the code that plays the diagrams in an element. Await it before mounting them. An article with only
 * flowcharts loads nothing. A type that isn't loaded stays a still, with its text version.
 *
 * @param container - The article, or a figure or a section of connected figures.
 */
export async function loadPlayers(container: Element): Promise<Result<void>> {
  const figures = [container, ...container.querySelectorAll('figure.relay-figure[data-type]')]
  const missing = new Set(figures.map((figure) => figure.getAttribute('data-type')))
  try {
    for (const [type, load] of Object.entries(loaders))
      if (missing.has(type) && !Object.hasOwn(playable, type)) playable[type] = await load()
    return success(undefined)
  } catch (cause) {
    return failure(
      'E_RUNTIME',
      'Could not load the code that plays a diagram.',
      'Check that the page serves every file of its bundle. The drawings stay readable without it.',
      { cause },
    )
  }
}
