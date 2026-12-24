type LayoutCode = 'E_LIMIT' | 'E_RUNTIME'

/** Recoverable geometry conflicts carry a route identity for source diagnostics. */
export class LayoutError extends Error {
  readonly repair: string
  readonly link?: string
  /** Set when there's too much to draw, or code that draws didn't load. Any other failure is `E_LAYOUT`. */
  readonly code?: LayoutCode
  constructor(message: string, repair: string, context: { link?: string; code?: LayoutCode; cause?: unknown } = {}) {
    super(message, context)
    this.repair = repair
    this.link = context.link
    this.code = context.code
  }
}
