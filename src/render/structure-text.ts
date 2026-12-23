/** Says the states of a state diagram, what goes on at once and each link, for its text version. */
import { oneLine, type Diagram, type Edge, type Group, type Mark, type Part } from '../contract.js'
import { groupsAround } from '../groups.js'
import { markMeanings } from '../state-words.js'

/** The marks that links go through. A start and an end are where they begin and stop. */
type Junction = Exclude<Mark, 'start' | 'end'>
type Side = 'from' | 'to'

interface Telling {
  edges: Edge[]
  parts: Map<string, Part>
  names: Map<string, string>
  regions: Set<string>
}

// The limit on groups allows one composite state with 15 regions.
const counts = ('two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen').split(' ')
const ordinals = ('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth ' +
  'thirteenth fourteenth fifteenth').split(' ')

type Region = NonNullable<Group['region']>
/** What a composite state with regions says about itself. */
export const atOnce = (name: string, { count }: Region) => `${name} holds ${counts[count - 2]} things at once`
/** What introduces the states of one region. */
export const inRegion = ({ index }: Region) => `In the ${ordinals[index - 1]}:`

/**
 * Names every state, composite state and region, and tells two states with the same name apart. Marks and
 * notes have no name to say.
 */
export function stateNames(view: Diagram): Map<string, string> {
  const named = [...view.nodes.filter((node) => !node.mark && !node.attached), ...view.groups.filter((g) => !g.region)]
  const labels = named.map(({ label }) => oneLine(label))
  const names = new Map(named.map(({ id }, i) => {
    const label = labels[i]
    if (labels.indexOf(label) === labels.lastIndexOf(label)) return [id, label]
    const around = groupsAround(view.groups, id).map((outer) => view.groups.find((group) => group.id === outer)!)
      .find((group) => !group.region)
    const place = around ? oneLine(around.label) + ', ' : ''
    return [id, `${label} (${place}${id})`]
  }))
  for (const { id, region, parent } of view.groups)
    if (region) names.set(id, `the ${ordinals[region.index - 1]} thing in ${names.get(parent!)}`)
  return names
}

function junctionAt({ parts }: Telling, id: string): Junction | undefined {
  const mark = parts.get(id)?.mark
  return mark === 'start' || mark === 'end' ? undefined : mark
}

/** What a start or an end belongs to: nothing for the diagram's own, else the composite state. */
const ownerOf = ({ parts, names }: Telling, id: string) => names.get(parts.get(id)!.group ?? '')

/** Says a state by its name, and a start or an end by what it does. */
function place(telling: Telling, id: string) {
  const name = telling.names.get(id)
  if (name) return name
  const owner = ownerOf(telling, id)
  return (telling.parts.get(id)!.mark === 'start' ? 'the start' : 'the end') + (owner ? ' of ' + owner : '')
}

function listed(items: string[], word: 'and' | 'or') {
  return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ` ${word} ` + items.at(-1)
}

const inBrackets = (label: string) => (label ? ` (${oneLine(label)})` : '')

const again = 'this point again'

/**
 * Finds the nearest places on one side of a junction, looking through any junctions on the way.
 *
 * @param told - The junction the sentence is about. A way that leads back to it goes no further.
 */
function beyond(telling: Telling, id: string, side: Side, told: string): string[] {
  const visited = new Set([id])
  const places: string[] = []
  // A set also gives the items that are added while it is read.
  for (const next of visited) {
    if (next === told) {
      places.push(again)
      continue
    }
    if (!junctionAt(telling, next)) {
      places.push(place(telling, next))
      continue
    }
    for (const edge of telling.edges)
      if (edge[side === 'to' ? 'from' : 'to'] === next) visited.add(edge[side])
  }
  return places
}

function condition(label: string) {
  if (!label) return ''
  const words = oneLine(label)
  return /^(if|when|unless|else|otherwise)\b/i.test(words) ? ' ' + words : ' if ' + words
}

/** What a junction waits for or follows, such as "After Paid (card approved), ". */
function before(telling: Telling, id: string, junction: Junction) {
  const sources = telling.edges.filter((edge) => edge.to === id).flatMap(({ from, label }) => {
    // What comes round again says so where it leaves.
    const places = beyond(telling, from, 'from', id).filter((place) => place !== again)
    const word = junctionAt(telling, from) === 'join' ? 'and' : 'or'
    return places.length ? [listed(places, word) + inBrackets(label)] : []
  })
  if (!sources.length) return ''
  if (junction !== 'join') return `After ${listed(sources, 'or')}, `
  return `After ${sources.length > 1 ? 'all of ' : ''}${listed(sources, 'and')}, `
}

const capitalized = (words: string) => words[0].toUpperCase() + words.slice(1)

/** One sentence for all the links of a choice, a split or a join, so the mark needs no name. */
function junctionSentence(telling: Telling, id: string, junction: Junction) {
  const targets = telling.edges.filter((edge) => edge.from === id).flatMap(({ to, label }) => {
    const places = beyond(telling, to, 'to', id)
    const word = junctionAt(telling, to) === 'choice' ? 'or' : 'and'
    const text = junction === 'choice' ? condition(label) : inBrackets(label)
    return places.length ? [listed(places, word) + text] : []
  })
  const opening = before(telling, id, junction)
  const several = junction === 'join' ? 'it goes to ' + listed(targets, 'and')
    : `${markMeanings[junction]}: ${targets.join(', ')}`
  const rest = !targets.length ? 'nothing follows' : targets.length > 1 ? several : 'it goes to ' + targets[0]
  return opening ? opening + rest : capitalized(rest)
}

function linkSentence(telling: Telling, { from, to, label }: Edge) {
  const { names, parts } = telling
  const text = label ? ': ' + oneLine(label) : ''
  if (parts.get(from)?.mark === 'start') {
    const owner = ownerOf(telling, from) ?? 'It'
    // An author's name keeps its own first letter. Relay wrote the name of a region.
    const subject = telling.regions.has(parts.get(from)!.group ?? '') ? capitalized(owner) : owner
    return `${subject} starts at ${place(telling, to)}${text}`
  }
  if (parts.get(to)?.mark === 'end') {
    const owner = ownerOf(telling, to)
    return `${names.get(from)} is an end${owner ? ' of ' + owner : ''}${text}`
  }
  return `${names.get(from)} goes to ${names.get(to)}${text}`
}

/** In source order, such as "Placed goes to Paid: card approved." */
export function linkSentences(view: Diagram): string[] {
  const telling = {
    edges: view.edges,
    parts: new Map(view.nodes.map((node) => [node.id, node])),
    names: stateNames(view),
    regions: new Set(view.groups.filter((group) => group.region).map((group) => group.id)),
  }
  const told = new Set<string>()
  const sentences = view.edges.flatMap((edge) => {
    const junctions = [edge.from, edge.to].flatMap((id) => {
      const junction = junctionAt(telling, id)
      return junction ? [{ id, junction }] : []
    })
    if (!junctions.length) return [linkSentence(telling, edge)]
    return junctions.flatMap(({ id, junction }) => {
      if (told.has(id)) return []
      told.add(id)
      return [junctionSentence(telling, id, junction)]
    })
  })
  // The author's own words can end the sentence.
  return sentences.map((sentence) => (/[.!?…]$/.test(sentence) ? sentence : sentence + '.'))
}
