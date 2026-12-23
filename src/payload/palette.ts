/** Checks the colors a published page carries. Anything but a plain hex value could reach another site. */
import { light, type Ink, type Palette } from '../render/ink.js'
import { check, record, type Rule } from './check.js'

const color: Rule<string> = (raw, at) => {
  check(typeof raw === 'string' && /^#[0-9a-f]{6}$/.test(raw), at, 'Expected a color as #rrggbb.')
  return raw
}
const colors = record(Object.fromEntries(Object.keys(light).map((token) => [token, color]))) as Rule<Ink>

/** Every token has to be there in both modes, so a drawing never mixes two palettes. */
export const palette: Rule<Palette> = record({ light: colors, dark: colors })
