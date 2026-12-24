/** Says in words what a picture shows, as a table or a list for everyone and in sentences for a screen reader. */
import type { View } from '../contract.js'
import { gitGraphWords } from './words/git-graph.js'
import { mindmapWords } from './words/mindmap.js'
import { pieWords } from './words/pie.js'
import { timelineWords } from './words/timeline.js'
import { xyChartWords } from './words/xychart.js'

/** All three are made from `picture.data`. */
export interface PictureWords {
  /** The line that opens it: "See the numbers" or "See it as a list". */
  label: string
  /** The table or the list, escaped. */
  html: string
  spoken: string
}

/** Returns the words of a view that has a `picture`. */
export function pictureWords(view: View): PictureWords {
  const { data } = view.picture!
  switch (data.kind) {
    case 'pie': return pieWords(data)
    case 'xychart': return xyChartWords(data)
    case 'mindmap': return mindmapWords(data)
    case 'timeline': return timelineWords(data)
    case 'gitGraph': return gitGraphWords(data)
  }
}
