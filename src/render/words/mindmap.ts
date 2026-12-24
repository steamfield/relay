/** What a mindmap says in a nested list and aloud. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'
import { nestedList, type Item } from './markup.js'

/** Reads each branch with its children, then goes into any branches below it. */
function spoken({ text, inside = [] }: Item): string[] {
  const names = inside.map((child) => child.text)
  const line = names.length ? text + ': ' + names.join(', ') : text
  return [line + '.', ...inside.filter((child) => child.inside?.length).flatMap(spoken)]
}

/** Groups each topic under the most recent topic one level above it. */
export function mindmapWords({ topics }: Extract<PictureData, { kind: 'mindmap' }>): PictureWords {
  const levels: Item[][] = [[]]
  for (const { name, depth } of topics) {
    const inside: Item[] = []
    levels[depth].push({ text: name, inside })
    levels[depth + 1] = inside
  }
  return {
    label: 'See it as a list',
    html: nestedList(levels[0]),
    spoken: [topics[0].name + '.', ...levels[1].flatMap(spoken)].join(' '),
  }
}
