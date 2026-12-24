/** What a timeline says in a nested list and aloud. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'
import { nestedList, type Item } from './markup.js'

/** Lists periods under their sections, leaving any before the first section at the outer level. */
export function timelineWords({ sections }: Extract<PictureData, { kind: 'timeline' }>): PictureWords {
  const items: Item[] = []
  const sentences: string[] = []
  for (const { name, periods } of sections) {
    if (name) sentences.push(name + '.')
    const inside = periods.map(({ name, events }) => {
      sentences.push(name + (events.length ? ': ' + events.join(', ') : '') + '.')
      return { text: name, inside: events.map((text) => ({ text })) }
    })
    if (name) items.push({ text: name, inside })
    else items.push(...inside)
  }
  return { label: 'See it as a list', html: nestedList(items), spoken: sentences.join(' ') }
}
