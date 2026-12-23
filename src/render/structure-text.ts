/** Says what is in a state, ER or class diagram and what each link means, for its text version. */
import {
  endsOf, oneLine,
  type Diagram, type Edge, type End, type Group, type Mark, type Part, type Row, type Section,
} from '../contract.js'
import { groupsAround } from '../groups.js'
import { markMeanings } from '../state-words.js'
import { ordinals, stateNames } from '../story/state-names.js'
import { endWords, keyMeanings, memberMeanings, relationWords, visibilities } from '../table-words.js'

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
type Region = NonNullable<Group['region']>
/** What a composite state with regions says about itself. */
export const atOnce = (name: string, { count }: Region) => `${name} holds ${counts[count - 2]} things at once`
/** What introduces the states of one region. */
export const inRegion = ({ index }: Region) => `In the ${ordinals[index - 1]}:`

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

/** Ends a sentence, unless the author's own words already do. */
export const ended = (words: string) => (/[.!?…]$/.test(words) ? words : words + '.')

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
  return sentences.map(ended)
}

/** Says a field on one line: "email, string, no two the same: Where the receipt goes". */
export function rowText({ name, type, keys = [], comment }: Row) {
  const facts = [name, type, ...keys.map((key) => keyMeanings[key])].filter(Boolean).join(', ')
  return comment ? `${facts}: ${oneLine(comment)}` : facts
}

/** Puts how many in front of a name. The name stays as written, because Relay can't make a plural. */
const counted = (name: string, howMany?: string) =>
  [howMany, howMany === endWords.any && 'of', name].filter(Boolean).join(' ')

/** Which table needs the other. It is the one there can be none or several of, for exactly one of the other. */
function dependence(edge: Edge, from: string, to: string) {
  const ends = endsOf(edge)
  if ((ends.from === 'one') === (ends.to === 'one')) return 'One can’t exist without the other.'
  const [dependent, needed] = ends.from === 'one' ? [to, from] : [from, to]
  return `${dependent} can’t exist without ${needed}.`
}

type Counted = [name: string, howMany?: string]

function relationSentence(from: Counted, verb: string, to: Counted) {
  const subject = counted(...from)
  // An author's own name or count keeps its first letter.
  const isRelays = Object.values<string | undefined>(endWords).includes(from[1])
  return `${isRelays ? capitalized(subject) : subject} ${verb} ${counted(...to)}.`
}

/** In source order, such as "One Customer places any number of Order." */
export function relationSentences(view: Diagram, names: Map<string, string>): string[] {
  return view.edges.flatMap((edge) => {
    const { label, endWords: words = {}, style } = edge
    const from = names.get(edge.from)!
    const to = names.get(edge.to)!
    const verb = label ? oneLine(label) : 'goes with'
    const sentence = relationSentence([from, words.from], verb, [to, words.to])
    return style === 'solid' ? [sentence, dependence(edge, from, to)] : [sentence]
  })
}

/** What introduces the fields and the methods of a class. */
export const sectionLead: Record<Section['kind'], string> = { fields: 'It has:', methods: 'It can:' }

/** Says a member of a class: "public: pay(method), gives Receipt, one shared by all." */
export function memberText(row: Row, kind: Section['kind']) {
  const { name, type, visibility, abstract, static: shared, comment } = row
  const facts = [
    name, type && (kind === 'methods' ? 'gives ' + type : type),
    abstract && memberMeanings.abstract, shared && memberMeanings.static,
  ].filter(Boolean).join(', ')
  const who = visibility ? visibilities[visibility].word + ': ' : ''
  return ended(who + facts + (comment ? ': ' + oneLine(comment) : ''))
}

/**
 * In source order, such as "Card acts as PaymentMethod." An author's words read from the first class. Relay's read
 * toward the mark, so a link with a mark at both ends and no words is said once each way.
 */
export function classSentences(view: Diagram, names: Map<string, string>): string[] {
  return view.edges.flatMap((edge) => {
    const { label, relation, endWords: words = {}, style } = edge
    const from: Counted = [names.get(edge.from)!, words.from]
    const to: Counted = [names.get(edge.to)!, words.to]
    if (label && !relation) return [relationSentence(from, oneLine(label), to)]
    const ends = endsOf(edge)
    const said = (end: End) => relationWords[end as keyof typeof relationWords][style]
    const back = ends.from === 'none' ? [] : [relationSentence(to, said(ends.from), from)]
    const isForward = ends.to !== 'none' || !back.length
    return isForward ? [relationSentence(from, said(ends.to), to), ...back] : back
  })
}
