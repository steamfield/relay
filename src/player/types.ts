import type { Diagram, Result } from '../contract.js'
import type { Frame } from '../story/index.js'
export type Options = { autoplay?: boolean; loop?: boolean }
export type Checkpoint = {
  time: number
  poster: boolean
  step?: string
  inspected?: boolean
  complete?: boolean
  reduced?: boolean
}
export type Controller = {
  play(): Result<void>
  pause(): Result<void>
  replay(): Result<void>
  select(id: string): Result<void>
  seek(ms: number): Result<void>
  snapshot(): Checkpoint
  destroy(): void
}
/** What the explorer adds when it mounts a figure. A section's palette stands in for one the scene doesn't have. */
export type Internal = Options & {
  checkpoint?: Checkpoint
  open?: (id: string) => void
  palette?: Diagram['palette']
}
export type Paint = (
  frame: Frame,
  mode: { since: number; accent: number | null; reduced: boolean; playing: boolean },
) => void
export type Controls = (host: HTMLElement, scene: Diagram, paint: Paint, options: Internal) => Controller
