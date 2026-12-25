/** What Relay knows about each type Mermaid draws: its words, its colors, its options and its limits. Only data. */
import type { PictureData, PictureKind, PictureName, PictureSeries } from '../contract.js'
import type { PictureType, Variable } from './type.js'
import { gitGraph } from './types/git-graph.js'
import { mindmap } from './types/mindmap.js'
import { pie } from './types/pie.js'
import { timeline } from './types/timeline.js'
import { xychart } from './types/xychart.js'

export type { OptionRule, PictureType, Variable } from './type.js'

/** What a reader sees on a part that opens one. "XY" means nothing to most people, so that one is a chart. */
export const pictureNames: Record<PictureKind, PictureName> = {
  pie: 'Pie chart',
  xychart: 'Chart',
  mindmap: 'Mindmap',
  timeline: 'Timeline',
  gitGraph: 'Git graph',
}

/** The types Mermaid draws for Relay. */
export const pictureTypes: Readonly<Record<PictureKind, PictureType>> = { pie, xychart, mindmap, timeline, gitGraph }

/** The bars and the lines of an XY chart, in the order they are written. */
export type SeriesTypes = readonly PictureSeries['type'][]

/** The series of an XY chart. No other type has any. */
export const seriesOf = (data: PictureData): SeriesTypes =>
  data.kind === 'xychart' ? data.series.map(({ type }) => type) : []

/** Gives each XY series its own fill in source order. */
export function variablesOf(kind: PictureKind, series: SeriesTypes = []): readonly Variable[] {
  const colors = series.map((type, i): Variable => ({
    name: 'plotColorPalette' + i, within: 'xyChart', fill: 'fill' + (i + 1),
    stroke: 'stroke', use: type === 'bar' ? 'area' : 'line',
  }))
  return [...colors, ...pictureTypes[kind].variables]
}

/** A character without a width. It tells two equal names on an axis apart, and never reaches a drawing. */
export const hiddenMark = '\u200b'

/** The most bytes a marked drawing can have, as UTF-8. */
export const mostBytes = 256 * 1024
