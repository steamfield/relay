/** Turns the colors an author wrote into ones that can be read where they are drawn. */
import type { Authored, ColorUse, Diagnostic, Diagram, Paint, Part, SequenceItem, Shade, Span } from '../contract.js'
import { picturePaint } from './picture-paint.js'
import { dark, light, type Palette, type Token } from './ink.js'
import { ground, job } from './jobs.js'
import { lineRatio, textRatio } from './derive.js'
import { contrast, mix, readColor, shade } from './value.js'
import { ownSwatches } from './roles.js'
import type { Look } from '../theme/look.js'

/** What an author's colors are drawn with and checked against. */
export interface HostColors {
  palette: Palette
  /** Named colors, by the class that uses them. */
  swatches: Record<string, Shade>
  /** How a theme draws. `null` is Relay's own look. Without one a scene keeps the look it has. */
  look?: Look | null
}

/** Relay's own colors, for a host that sets none. */
export const relayColors: HostColors = { palette: { light, dark }, swatches: ownSwatches }

/** A still drawing fills a part with its color. In a story the color is at the edge, and text is on the face. */
export type Place = 'plain' | 'story'

/**
 * Every color a theme's print has behind the words of a part with a job, in one mode. It's undefined when that's the
 * job's color alone. The prints are in `src/render`, which this folder can't use, so whoever paints a scene passes it.
 */
export type BehindJobs = (
  part: Part, look: Look | undefined, palette: Palette, mode: keyof Palette,
) => string[] | undefined

type Target = 'part' | 'group' | 'link'
type Mode = keyof Palette
type Swap = { property: 'text' | 'line'; mode: Mode }

/** The lowest contrast of an ink with everything behind it. */
const least = (ink: string, behind: string[]) => Math.min(...behind.map((color) => contrast(ink, color)))

function inkOn(behind: string[], palette: Palette, mode: Mode) {
  const other = mode === 'dark' ? 'light' : 'dark'
  // Of one color at least black or white is far enough away. Between two there may be no such ink.
  return [palette[mode].ink, palette[other].ink, palette.light.onPlate, '#000000', '#ffffff']
    .find(ink => least(ink, behind) >= textRatio)
    ?? (least('#000000', behind) > least('#ffffff', behind) ? '#000000' : '#ffffff')
}

/** Fades the color of an area, only as far as the lines and words on top of it need. */
function groundFor(fill: Shade, palette: Palette): Shade {
  const faded = (mode: Mode) => {
    const { paper, stroke, heading } = palette[mode]
    for (let share = 0; share < 1; share += 1 / 32) {
      // A pale color mixed with a dark page turns gray, so there it gets darker and keeps its hue.
      const ground = mode === 'dark' ? shade(fill.dark, [-share, 1]) : mix(fill.light, paper, share)
      if (contrast(stroke, ground) >= lineRatio && contrast(heading, ground) >= textRatio) return ground
    }
    return paper
  }
  return { light: faded('light'), dark: faded('dark') }
}

/** Returns the colors to draw with and each written color replaced because it was too hard to read. */
export function readable(
  written: Paint,
  of: Target,
  place: Place,
  palette: Palette,
  surface?: Token,
  printed?: (mode: Mode) => string[] | undefined,
): { paint: Paint; swaps: Swap[] } {
  const swaps: Swap[] = []
  const area = of === 'group' && written.fill
  const paint = area ? { ...written, fill: groundFor(area, palette) } : written
  const line = paint.line && { ...paint.line }
  const flat = of === 'group' || (of === 'part' && place === 'plain' && surface !== 'plate')
  const behind = flat ? paint.fill : undefined
  const text = paint.text ? { ...paint.text } : behind && { light: '', dark: '' }
  for (const mode of ['light', 'dark'] as const) {
    const p = palette[mode]
    if (line && contrast(line[mode], p.paper) < lineRatio) {
      line[mode] = contrast(p.line, p.paper) >= lineRatio ? p.line : inkOn([p.paper], palette, mode)
      swaps.push({ property: 'line', mode })
    }
    if (!text) continue
    const backgrounds = behind ? [behind[mode]] : printed?.(mode) ?? [p[surface ?? (of === 'link' ? 'paper' : 'face')]]
    if (paint.text && least(text[mode], backgrounds) >= textRatio) continue
    text[mode] = inkOn(backgrounds, palette, mode)
    if (paint.text) swaps.push({ property: 'text', mode })
  }
  return { paint: { ...paint, ...(line && { line }), ...(text && { text }) }, swaps }
}

function resolve(written: Authored, { palette, swatches }: HostColors, notes: Set<string>) {
  const paint: Paint = {}
  for (const property of ['fill', 'line', 'text'] as const) {
    const value = written[property]
    if (!value) continue
    paint[property] = {
      light: readColor(value.color, palette.light.paper)!,
      dark: readColor(value.color, palette.dark.paper)!,
    }
  }
  if (written.swatch) {
    const { name } = written.swatch
    if (Object.hasOwn(swatches, name)) paint.fill = swatches[name]
    else notes.add(`No color is defined for the class “${name}”.`)
  }
  return paint
}

function partSurface(part: Part, place: Place): Token {
  if (part.kind === 'gateway' || part.rows.length) return 'plate'
  if (part.shape === 'note' || (place === 'plain' && part.shape === 'diamond')) return 'tint'
  const kind = job(part)
  if (place === 'plain' && kind) return kind
  return part.outside ? 'outside' : 'face'
}

function paintGrounds(items: SequenceItem[], fill: (key: string) => Shade | undefined): SequenceItem[] {
  const nested = <T extends { items: SequenceItem[] }>(item: T) =>
    ({ ...item, items: paintGrounds(item.items, fill) })
  return items.map(item => {
    if (item.type === 'block') return { ...item, branches: item.branches.map(nested) }
    if (item.type !== 'ground') return item
    const { color, ...area } = nested(item)
    const shade = fill(item.key)
    return shade ? { ...area, color: shade } : area
  })
}

/** Gives a scene the look it's drawn with. */
function dressed<T extends Diagram>(scene: T, look: HostColors['look']): T {
  if (look === undefined) return scene
  const { look: _, ...rest } = scene
  return (look ? { ...rest, look } : rest) as T
}

/** Says that a color an author wrote isn't the one that is drawn in one mode. */
function replaced(
  property: 'fill' | 'line' | 'text',
  { color, range }: { color: string; range: Span },
  mode: Mode,
  place: Place,
): Diagnostic {
  const where = place === 'plain' ? 'still drawing' : 'story'
  return {
    code: 'W_CONTRAST', severity: 'warning', range,
    message: `Relay replaced ${property} color ${color} in the ${mode} ${where} because it was hard to see.`,
    repair: `Choose a color with at least ${property === 'line' ? lineRatio : textRatio}:1 contrast.`,
  }
}

const propertyOf: Record<ColorUse, 'fill' | 'line' | 'text'> = { area: 'fill', ground: 'fill', line: 'line', text: 'text' }

/**
 * Says which of the colors its author gave a picture had to change. The colors aren't kept, because a picture
 * finds them again from the palette it's drawn with.
 */
function pictureWarnings({ picture, layouts }: Diagram, palette: Palette): Diagnostic[] {
  const { own } = picture!
  const drawings = Object.values(layouts).map((layout) => layout.picture!.svg).join('')
    .replace(/ stroke="@own\d+" stroke-width="0"/g, '')
  // A theme often has twelve colors for a pie with four slices.
  const isDrawn = (role: string) => new RegExp(`"@(?:on-)?${role}"`).test(drawings)
  const warnings = picturePaint(picture!, palette).swaps.filter(({ role }) => isDrawn(role)).map(({ role, own: i, mode }) =>
    replaced(role.startsWith('text-') ? 'text' : propertyOf[own[i].use], own[i], mode, 'plain'))
  // All colors in one directive have its place, so the same color twice would say the same thing twice.
  const said = new Map(warnings.map((warning) => [warning.range!.start + warning.message, warning]))
  return [...said.values()]
}

function painter(colors: HostColors, place: Place) {
  const warnings = new Map<string, Diagnostic>()
  const notes = new Set<string>()
  function paint(
    written: Authored | undefined, of: Target, surface?: Token, printed?: (mode: Mode) => string[] | undefined,
  ) {
    if (!written) return
    const raw = resolve(written, colors, notes)
    if (!Object.keys(raw).length) return
    const { paint, swaps } = readable(raw, of, place, colors.palette, surface, printed)
    for (const { property, mode } of swaps) {
      const { color, origin, range } = written[property]!
      const warning = replaced(property, { color, range }, mode, place)
      warnings.set(`${origin}:${range.start}:${property}:${mode}`, warning)
    }
    return paint
  }
  return { paint, warnings, notes }
}

/**
 * Fills `paint` and `legend` from what the author wrote, and puts the host's look on the scene. This is the only place that mixes a transparent color
 * with the paper, looks up a swatch or checks contrast.
 *
 * @param behind - What the look's print has behind a job's words.
 * @returns The scene without `styles`, ready to draw and publish. `notes` name the classes that have no color.
 */
export function paintScene(
  input: Diagram,
  colors: HostColors,
  behind: BehindJobs,
): { scene: Diagram; warnings: Diagnostic[]; notes: string[] } {
  const scene = dressed(input, colors.look)
  if (scene.picture) return { scene, warnings: pictureWarnings(scene, colors.palette), notes: [] }
  if (!scene.styles) return { scene, warnings: [], notes: [] }
  const { styles, legend: previous, ...painted } = scene
  const place = scene.story ? 'story' : 'plain'
  const { paint, warnings, notes } = painter(colors, place)
  function apply<T extends { paint?: Paint }>(target: T, color?: Paint) {
    const { paint, ...rest } = target
    return color ? { ...rest, paint: color } : rest
  }
  // In a story a job's words are on a clear face, and on a plate there is no job behind them.
  const printed = (n: Part) => place === 'story' || partSurface(n, place) === 'plate' ? undefined
    : (mode: Mode) => behind(n, scene.look, colors.palette, mode)
  painted.nodes = scene.nodes.map(n =>
    apply(n, paint(styles.parts.get(n.id), 'part', partSurface(n, place), printed(n))))
  painted.groups = scene.groups.map(g => apply(g, paint(styles.groups.get(g.id), 'group', ground(g, scene))))
  painted.edges = scene.edges.map(e => apply(e, paint(styles.links.get(e.id), 'link')))
  if (scene.sequence) {
    const items = paintGrounds(scene.sequence.items, key => {
      const written = styles.grounds.get(key)
      const fill = written && resolve(written, colors, notes).fill
      return fill && groundFor(fill, colors.palette)
    })
    painted.sequence = { ...scene.sequence, items }
  }
  const legend = styles.legend.flatMap(({ label, color }) => {
    // In a sequence every color belongs to an area.
    const sample = paint(color, scene.sequence ? 'group' : 'part')
    if (!sample) return []
    const { text, ...swatch } = sample
    // A class that only colors words needs a sample of them.
    return [{ label, paint: swatch.fill || swatch.line ? swatch : { text } }]
  })
  return {
    scene: legend.length ? { ...painted, legend } : painted,
    warnings: [...warnings.values()],
    notes: [...notes],
  }
}

/**
 * Gets a prepared scene ready to draw or publish. With `colors` it's painted again, and without them it keeps
 * the paint it was prepared with. Anything that isn't a scene comes back as it is, for the validator to refuse.
 */
export function repainted(input: Diagram, colors: HostColors | undefined, behind: BehindJobs): { scene: Diagram; warnings: Diagnostic[] } {
  if (!input || typeof input !== 'object') return { scene: input, warnings: [] }
  const has = (field: 'styles' | 'picture') => Object.getOwnPropertyDescriptor(input, field)?.value !== undefined
  if (colors && has('picture')) return paintScene(input, colors, behind)
  const written = Object.getOwnPropertyDescriptor(input, 'styles')
  if (!written || !('value' in written)) return { scene: colors ? dressed(input, colors.look) : input, warnings: [] }
  if (colors) return paintScene(input, colors, behind)
  const { styles, ...painted } = input
  return { scene: painted, warnings: [] }
}
