/** Lays the drawings of a prepared document out on one page, and each one alone at its own size. */
import type { HostColors } from '../color/author.js'
import type { Colors } from '../color/roles.js'
import { failure, success, type Diagnostic, type Result } from '../contract.js'
import { DEFAULT_WIDTH, options as publishOptions } from '../publish/checks.js'
import type { PreparedRoot, PreparedView } from '../publish/prepare.js'
import { dark, escape, light, type Ink } from '../render/ink.js'
import { forDrawing, still } from '../render/svg.js'
import { readOptions } from '../render/options.js'
import { facts, totals } from './describe.js'
import { partsIn, summarizeView, type ViewSummary } from './summary.js'

/** How to draw a sheet. */
export interface SheetOptions {
  layout?: 'wide' | 'compact'
  theme?: 'light' | 'dark'
  colors?: Colors
  /** The column width, in pixels, that the roots were prepared for. 1088 by default. */
  column?: number
}
/** One drawing with its legend. Its size is in CSS pixels. */
export interface Picture {
  /** A file name no other picture on the sheet has, even where case doesn't count. */
  name: string
  /** A page that holds only this drawing, with no margin. */
  html: string
  width: number
  height: number
}
/** Every drawing of a document on one page, and each one alone. */
export interface Sheet {
  /** Warnings for the team's colors, once for the whole sheet. */
  warnings: Diagnostic[]
  html: string
  /** One for each view, in the order they appear on the page. */
  pictures: Picture[]
}
interface Drawing {
  svg: string
  width: number
  height: number
}

type Settings = Required<Omit<SheetOptions, 'colors'>> & { colors?: HostColors; warnings: Diagnostic[] }

function readSheetOptions(input: SheetOptions): Result<Settings> {
  const read = readOptions(input, ['layout', 'theme', 'column', 'colors'])
  if (!read.ok) return read
  const { layout = 'wide', theme = 'light', column = DEFAULT_WIDTH } = read.value
  if (!['wide', 'compact'].includes(layout) || !['light', 'dark'].includes(theme))
    return failure('E_INPUT', 'Unknown sheet layout or theme.', 'Use wide or compact and light or dark.')
  const checked = publishOptions({ width: column, colors: read.value.colors }, true)
  if (!checked.ok) return checked
  const { palette, swatches, warnings } = checked.value
  const colors = palette && swatches ? { palette, swatches } : undefined
  return success({ layout, theme, column, colors, warnings: [...warnings] })
}

/** Whether this is a root of a publication, for callers without type checking. */
function isPrepared(root: PreparedRoot | undefined): boolean {
  return Array.isArray(root?.views) && root.views.every((view) => view?.scene && view.range && view.fit && view.notes)
}

function draw({ scene }: PreparedView, { layout, theme, colors, warnings }: Settings): Result<Drawing> {
  const ready = forDrawing(scene, colors)
  if (!ready.ok) return ready
  warnings.push(...ready.value.warnings)
  const svg = still(ready.value.scene, { layout, theme }, colors?.palette)
  if (!svg.ok) return svg
  // Only the renderer knows how much room the legend and the notes took.
  const [, width, height] = /^<svg [^>]*? width="([\d.]+)" height="([\d.]+)"/.exec(svg.value)!
  return success({
    svg: svg.value,
    width: Math.ceil(Number(width)),
    height: Math.ceil(Number(height)),
  })
}

/** File systems stop at 255 bytes, and a path spells one Japanese character with nine. */
const nameLimit = 200

/** Numbers only names already taken, including ones a part such as api-2 can claim. */
function pictureNames(views: ViewSummary[]): string[] {
  const used = new Set<string>()
  return views.map(({ path }) => {
    const base = path.slice(0, nameLimit).replace(/%.?$/, '')
    let name = base
    let count = 1
    while (used.has(name.toLowerCase())) name = base + '-' + ++count
    used.add(name.toLowerCase())
    return name + '.png'
  })
}

function page(title: string, { paper, ink }: Ink, styles: string, body: string): string {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width">' +
    `<title>${escape(title)}</title>` +
    `<style>body{margin:0;background:${paper};color:${ink}}${styles}</style></head><body>${body}</body></html>`
  )
}

const sheetStyles = ({ muted }: Ink) =>
  'body{padding:32px;font:15px/1.5 system-ui,sans-serif}' +
  'h1{margin:0;font-size:18px}h2,h3{margin:0;font-size:16px}p{margin:0 0 12px}' +
  'section{display:flex;flex-wrap:wrap;gap:40px;margin-top:40px}article{max-width:100%}' +
  `article p{color:${muted}}` +
  'figure{margin:0;overflow-x:auto}img{display:block}'

/**
 * Writes a view's words above its drawing. The drawing is an image because every SVG names its title
 * and description with the same IDs, and an image keeps those to itself.
 */
function entry(
  view: ViewSummary,
  { svg, width, height }: Drawing,
  layout: 'wide' | 'compact',
  outermost: boolean,
) {
  const title = escape(view.title || 'Untitled diagram')
  const level = outermost ? 'h2' : 'h3'
  const source = 'data:image/svg+xml,' + encodeURIComponent(svg)
  return (
    `<article><${level}>${title}</${level}><p>${escape(facts(view, layout).join(' · '))}</p>` +
    `<figure><img alt="${title}" width="${width}" height="${height}" src="${escape(source)}"></figure></article>`
  )
}

/**
 * Returns every view of a prepared document on one HTML page, and a picture of each. The page has no
 * scripts and asks for nothing from outside. Its sizes are those `describe` prints, which leave out
 * the legend; a picture's own size includes it.
 */
export function renderSheet(roots: PreparedRoot[], options: SheetOptions = {}): Result<Sheet> {
  const read = readSheetOptions(options)
  if (!read.ok) return read
  if (!Array.isArray(roots) || !roots.every(isPrepared))
    return failure(
      'E_INPUT',
      'Expected a list of prepared diagrams.',
      'Pass the roots of a prepared document.',
    )
  const { layout, theme, column, colors, warnings } = read.value
  // A document prepared in a team's colors brings them along.
  const pageColors = (colors?.palette ?? roots.flatMap((root) => root.views)[0]?.scene.palette ?? { light, dark })[theme]

  const drawings: Drawing[] = []
  for (const view of roots.flatMap((root) => root.views)) {
    const drawn = draw(view, read.value)
    if (!drawn.ok) return drawn
    drawings.push(drawn.value)
  }

  const diagrams = roots.map((root) => root.views.map(summarizeView))
  const views = diagrams.flat()
  const names = pictureNames(views)
  const pictures = drawings.map(({ svg, width, height }, i) => ({
    name: names[i],
    html: page(views[i].title || names[i], pageColors, 'svg{display:block}', svg),
    width,
    height,
  }))

  const remaining = drawings.values()
  const sections = diagrams.map(
    (run) =>
      `<section>${run.map((view, i) => entry(view, remaining.next().value!, layout, i === 0)).join('')}</section>`,
  )
  const heading = views.length
    ? totals({ diagrams, parts: partsIn(diagrams), column }, layout)
    : 'There are no diagrams to show.'
  const html = page('Relay diagrams', pageColors, sheetStyles(pageColors), `<h1>${heading}</h1>${sections.join('')}`)
  return success({ html, pictures, warnings })
}
