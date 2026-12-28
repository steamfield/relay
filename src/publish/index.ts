/** Static publication and remark integration. The validation-only entry omits the renderer. */
export {
  validateDocument,
  type ValidationOptions,
  type ValidationReport,
  type Finding,
} from './validation.js'
export { prepareDocument, type PreparedRoot, type PreparedView, type Publication } from './prepare.js'
export type { PublishOptions } from './checks.js'
export { remarkRelay, type RemarkOptions } from './remark.js'
export type { Look, OwnTheme, PrintName, Theme, ThemeName } from '../theme/index.js'
