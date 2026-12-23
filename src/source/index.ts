/** Public single-block parser. Importing it never loads either Markdown parser. */
export { spelledPath } from '../paths.js'
export { parse, toView } from './parse.js'
export type { ParsedView, Action, NamedRange, Positioned } from './parse.js'
