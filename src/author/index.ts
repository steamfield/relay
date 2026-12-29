/**
 * What an author needs to know about a document they can't see. Every function takes Markdown or a
 * prepared document and returns data, text or a page, so an editor, a command or a server can offer the same tools.
 */
export { checkMarkdown, summarize } from './summary.js'
export { chooseView } from './choose-view.js'
export { describe, skippedLine } from './describe.js'
export { drawView, renderSheet } from './sheet.js'
export { partAt, partsNamed } from './mentions.js'
export { completionsAt } from './complete.js'
export { explainAt } from './explain.js'
export { renamePart } from './rename.js'
export type { DrawnSize, Summary, ViewSummary } from './summary.js'
export type { Picture, Sheet, SheetOptions, ViewOptions } from './sheet.js'
export type { NamedPart, PartName } from './mentions.js'
export type { Edit, Rename } from './rename.js'
export type { CommandHelp } from './commands.js'
export type { Completion } from './complete.js'
export type { Explanation } from './explain.js'
export type { Fit, Saving } from '../layout/fit.js'
export type { Look, OwnTheme, PrintName, Theme, ThemeName } from '../theme/index.js'
