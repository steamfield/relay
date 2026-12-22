/**
 * What an author needs to know about a document they can't see. Every function takes Markdown or a
 * prepared document and returns data or text, so an editor, a command or a server can offer the same tools.
 */
export { checkMarkdown, summarize } from './summary.js'
export { describe } from './describe.js'
export type { DrawnSize, Summary, ViewSummary } from './summary.js'
export type { Fit, Saving } from '../layout/fit.js'
