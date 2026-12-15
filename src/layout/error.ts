/** Recoverable geometry conflicts carry a route identity for source diagnostics. */
export class LayoutError extends Error {
  readonly repair: string
  readonly link?: string
  constructor(message: string, repair: string, context: { link?: string; cause?: unknown } = {}) {
    super(message, context)
    this.repair = repair
    this.link = context.link
  }
}
