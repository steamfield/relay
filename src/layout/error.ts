/** Recoverable geometry conflicts carry a route identity for source diagnostics. */
export class LayoutError extends Error {
  readonly repair: string
  readonly link?: string
  /** Set when there's too much to draw. Any other failure is `E_LAYOUT`. */
  readonly code?: 'E_LIMIT'
  constructor(message: string, repair: string, context: { link?: string; code?: 'E_LIMIT'; cause?: unknown } = {}) {
    super(message, context)
    this.repair = repair
    this.link = context.link
    this.code = context.code
  }
}
