/** Public single-block parser. Importing it never loads either Markdown parser. */
export { parse, toView } from './parse.js'
export type { ParsedView, Action, NamedRange, Positioned } from './parse.js'
