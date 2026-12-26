/** Describes the view and its current step for readers without the drawing. */
import { endsOf, heading, insideText, oneLine } from '../contract.js'
import type { Diagram, Edge, End, Group, Part, SequenceItem } from '../contract.js'
import { groupsAround } from '../groups.js'
import { branchWords, endWords, notTaken, stateWords, unnamedGroup } from '../sequence-words.js'
import type { Frame } from '../story/sample.js'
import { names } from '../story/account.js'
import type { TaskAddresses } from './gantt-links.js'
import { planList, planText, spokenTask } from './gantt-text.js'
import { escape } from './text.js'
import { pictureWords } from './picture-text.js'
import { stateNames } from '../story/state-names.js'
import {
  atOnce, classSentences, ended, inRegion, linkSentences, memberText, relationSentences, rowText, sectionLead,
} from './structure-text.js'

function endpoints(edge: Edge, labels: Map<string, string>) {
  const { from, to } = endsOf(edge)
  const start = labels.get(edge.from)!
  const end = labels.get(edge.to)!
  const arrow = (kind: End) =>
    kind === 'arrow' || kind === 'open' || kind === 'half-top' || kind === 'half-bottom'
  const mark = (kind: End, name: string) =>
    kind === 'circle' || kind === 'cross' ? kind + ' at ' + name : ''
  const direction = arrow(from) ? (arrow(to) ? ' ↔ ' : ' ← ') : arrow(to) ? ' → ' : ' — '
  return [start + direction + end, mark(from, start), mark(to, end)]
    .filter(Boolean)
    .join(' · ')
}

/** One thing that is said about a sequence, with what a branch holds under it. */
interface Entry {
  text: string
  link?: { label: string; href: string }
  items: Entry[]
  /**
   * Set on a composite state whose regions run at once and on each region in it, and on a class and on its fields
   * or methods.
   */
  role?: 'together' | 'region' | 'class' | 'section'
}
type Message = Extract<SequenceItem, { type: 'message' }>

const entry = (text: string, items: Entry[] = []): Entry => ({ text, items })

function messageEntry({ number, central }: Message, edge: Edge, labels: Map<string, string>) {
  const circled = { from: [edge.from], to: [edge.to], both: [edge.from, edge.to] }
  const parts = central ? circled[central] : []
  const ends = [endpoints(edge, labels), ...parts.map((part) => 'circle at ' + labels.get(part))]
  const words = edge.label ? ': ' + oneLine(edge.label) : ''
  return entry((number ? number + '  ' : '') + ends.join(' · ') + words)
}

/** Lists a sequence in order. A ground only colors its messages, so they are listed without it. */
function conversation(view: Diagram, labels: Map<string, string>): Entry[] {
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const { items, links = [] } = view.sequence!

  function read(items: SequenceItem[]): Entry[] {
    const found: Entry[] = []
    // The source says that a participant ends before it writes the message that ends it.
    let ending: Entry[] = []
    for (const item of items) {
      switch (item.type) {
        case 'message':
          found.push(messageEntry(item, edges.get(item.key)!, labels), ...ending)
          ending = []
          break
        case 'state':
          found.push(entry(stateWords(item.state, item.detail, labels.get(item.part))))
          break
        case 'end':
          ending.push(entry(endWords(labels.get(item.part)!)))
          break
        case 'note':
          found.push(entry(`Note on ${item.parts.map((part) => labels.get(part)).join(' and ')}: ${oneLine(item.text)}`))
          break
        case 'busy':
          found.push(entry(labels.get(item.part) + (item.on ? ' is busy' : ' is no longer busy')))
          break
        case 'ground':
          found.push(...read(item.items))
          break
        case 'block':
          for (const [i, { text, items, taken }] of item.branches.entries()) {
            const lead = branchWords(item.kind, i, item.branches.length, text)
            found.push(entry(lead + oneLine(text) + (taken === false ? notTaken : ''), read(items)))
          }
      }
    }
    return [...found, ...ending]
  }
  const linked = links.map(({ part, ...link }) => ({ ...entry(labels.get(part)! + ': '), link }))
  return [...read(items), ...linked]
}

/** Writes an entry on one line. What a branch holds goes in brackets, so its end can be heard. */
function spoken({ text, link, items, role }: Entry): string {
  if (role === 'region') return text + ' ' + items.map(spoken).join(', ')
  if (role === 'section') return text + ' ' + items.map(spoken).reduce(sentence)
  if (role === 'class') return [text, ...items.map(spoken)].reduce(sentence)
  const inside = items.length ? ' (' + items.map(spoken).reduce(sentence) + ')' : ''
  return text + (link ? `${link.label} (${link.href})` : '') + inside
}

/** What runs at once is said in sentences of its own. Further in, brackets show where it ends. */
function outermost(entry: Entry) {
  return entry.role === 'together' ? [entry.text, ...entry.items.map(spoken)].reduce(sentence) : spoken(entry)
}

function nestedList(entries: Entry[]): string {
  const rows = entries.map(({ text, link, items }) => {
    const anchor = link ? `<a href="${escape(link.href)}">${escape(link.label)}</a>` : ''
    return `<li>${escape(text)}${anchor}${items.length ? nestedList(items) : ''}</li>`
  })
  return `<ul>${rows.join('')}</ul>`
}

// Authored summaries, descriptions and messages can carry their own punctuation.
function sentence(text: string, part: string) {
  return text + (/[.!?…]$/.test(text) ? ' ' : '. ') + part
}

function partName(n: Part, labels: Map<string, string>) {
  return [labels.get(n.id), n.subtitle, n.outside ? 'outside' : null, n.inside ? insideText(n.inside) : null]
    .filter(Boolean)
    .join(' · ')
}

/** A state, ER or class diagram says each link as a sentence, and lists its parts by group. So does a plan. */
const inSentences = ({ type }: Diagram) => type === 'state' || type === 'er' || type === 'class' || type === 'gantt'

const namesOf = (view: Diagram) => (inSentences(view) ? stateNames(view) : names(view))

/**
 * The parts that have a name to say. A mark is said by what it does, in the sentences about its links, and an
 * attached note after what it belongs to.
 */
const named = (view: Diagram) => view.nodes.filter((n) => !n.mark && !n.attached)

/** The parts a view without a title is called after. A free note in a class diagram isn't one of its classes. */
const titled = (view: Diagram) => named(view).filter((n) => view.type !== 'class' || n.shape !== 'note')

const notesOn = (view: Diagram, id: string) =>
  view.nodes.filter((n) => n.attached === id).map((n) => entry('Note: ' + oneLine(n.label)))

const rowsOf = ({ sections = [] }: Part) => sections.flatMap(({ rows }) => rows.map((row) => entry(rowText(row))))

/**
 * Whether each part is listed with its rows and notes and under its group. Any other drawing names all its parts, and
 * then the groups.
 */
const listsByGroup = (view: Diagram) =>
  view.type === 'er' || view.type === 'class' || view.nodes.some((n) => n.attached) ||
  view.groups.some((g) => g.parent || view.type === 'state')

/** A class in sentences: "PaymentMethod, interface. It can: pay(amount), gives Receipt." */
function classEntry(view: Diagram, labels: Map<string, string>, n: Part): Entry {
  // Nothing else says that a note without a class is one.
  if (n.shape === 'note') return entry('Note: ' + oneLine(n.label))
  const sections = (n.sections ?? []).map(({ kind, rows }): Entry =>
    ({ ...entry(sectionLead[kind], rows.map((row) => entry(memberText(row, kind)))), role: 'section' }))
  const name = [labels.get(n.id), n.subtitle, n.outside && 'outside', n.inside && insideText(n.inside)]
    .filter(Boolean).join(', ')
  return { ...entry(ended(name), [...sections, ...notesOn(view, n.id)]), role: 'class' }
}

function partEntry(view: Diagram, labels: Map<string, string>, n: Part): Entry {
  if (view.type === 'class') return classEntry(view, labels, n)
  return entry(partName(n, labels), [...rowsOf(n), ...notesOn(view, n.id)])
}

function groupEntry(view: Diagram, labels: Map<string, string>, group: Group): Entry {
  const items = [...notesOn(view, group.id), ...contents(view, labels, group.id)]
  if (group.region) return { ...entry(inRegion(group.region), items), role: 'region' }
  const label = labels.get(group.id)!
  const region = view.groups.find((g) => g.region && g.parent === group.id)?.region
  if (!region) return entry(heading({ ...group, label }), items)
  return { ...entry(heading({ ...group, label: atOnce(label, region) }), items), role: 'together' }
}

/** Lists each part once, directly under the group it belongs to. */
function contents(view: Diagram, labels: Map<string, string>, parent?: string): Entry[] {
  const here = ({ id }: { id: string }) => groupsAround(view.groups, id)[0] === parent
  const parts = named(view).filter(here)
  const groups = view.groups.filter(here)
  return [
    ...parts.map((n) => partEntry(view, labels, n)),
    ...groups.map((g) => groupEntry(view, labels, g)),
  ]
}

/** The parts and groups of a view, each in one phrase. */
function members(view: Diagram, labels: Map<string, string>) {
  const description = view.accessible?.description ?? ''
  if (listsByGroup(view)) return [description, ...contents(view, labels).map(outermost)].filter(Boolean)
  const parts = named(view).map((n) => partName(n, labels))
  const groups = view.groups.map((g) => {
    const title = heading({ ...g, label: g.label || unnamedGroup })
    return title + ' — ' + g.nodes.map((n) => labels.get(n)).join(', ')
  })
  return [description, parts.join(', '), ...groups].filter(Boolean)
}

function connections(view: Diagram, labels: Map<string, string>) {
  if (view.type === 'state') return linkSentences(view)
  if (view.type === 'er') return relationSentences(view, labels)
  if (view.type === 'class') return classSentences(view, labels)
  return view.edges.map((edge) =>
    [endpoints(edge, labels), oneLine(edge.label)].filter(Boolean).join(' · '),
  )
}

function planInventory(view: Diagram) {
  const { opening, sections, markers } = planText(view)
  const said = sections.map(({ name, tasks }) => (name === undefined ? '' : name + ': ') + tasks.map(spokenTask).join(' '))
  return [view.accessible?.description, opening, ...said, markers].flatMap((part) => part || []).reduce(sentence)
}

function inventoryOf(view: Diagram, labels: Map<string, string>) {
  if (view.plan) return planInventory(view)
  if (view.picture)
    return [view.accessible?.description, pictureWords(view).spoken].flatMap((part) => part || []).reduce(sentence)
  const said = members(view, labels)
  if (view.sequence) return [...said, ...conversation(view, labels).map(spoken)].reduce(sentence)
  const links = connections(view, labels)
  if (inSentences(view)) return [...said, ...links].reduce(sentence)
  return [...said, ...links].filter(Boolean).join('. ')
}

/** Include disconnected parts, directed relations and the displayed outcome. */
export function describe(view: Diagram, frame: Frame) {
  const labels = namesOf(view)
  const links = view.nodes.filter(n => n.href).map(n => `${labels.get(n.id)} (${n.href})`)
  const inventory = [inventoryOf(view, labels), ...links].reduce(sentence)
  const record = view.transcript.find((entry) => entry.id === frame.step)
  const title =
    view.accessible?.title || view.picture?.title || view.title || frame.caption ||
    (view.plan ? 'Plan' : '') ||
    titled(view).slice(0, 3).map((n) => labels.get(n.id)).join(' · ')
  const description = [view.summary, inventory, record?.caption, ...(record?.events ?? []), record?.outcome]
    .flatMap((part) => part || [])
    .reduce(sentence)
  return { title, inventory, description, record }
}

/** Writes what a picture shows, closed. It's not in `.relay-relations`, which a page can hide. */
function pictureText(view: Diagram): string {
  const { label, html } = pictureWords(view)
  const description = view.accessible?.description
  return (description ? `<p>${escape(description)}</p>` : '') +
    `<details class="relay-numbers"><summary>${label}</summary><div>${html}</div></details>`
}

/**
 * Writes the inventory for a page. The conversation of a sequence is a list, with a list in it for each branch.
 * @param leadsTo - Where the tasks of a plan lead.
 */
export function relations(view: Diagram, leadsTo: TaskAddresses = new Map()): string {
  if (view.picture) return pictureText(view)
  const labels = namesOf(view)
  const addresses = view.nodes.flatMap(({ id, href }) =>
    href ? [`<a href="${escape(href)}" rel="noopener noreferrer">${escape(labels.get(id)!)}</a>`] : [],
  )
  const extra = addresses.length ? `<p>${addresses.join(' · ')}</p>` : ''
  if (view.plan) {
    const plan = planText(view)
    const paragraphs = (words: (string | undefined)[]) => words.map((text) => (text ? `<p>${escape(text)}</p>` : '')).join('')
    const lead = paragraphs([view.accessible?.description, plan.opening])
    return `<div class="relay-relations">${lead}${planList(plan, leadsTo)}${paragraphs([plan.markers])}${extra}</div>`
  }
  if (listsByGroup(view)) {
    const links = connections(view, labels).join(inSentences(view) ? ' ' : '. ')
    const description = view.accessible?.description ? `<p>${escape(view.accessible.description)}</p>` : ''
    const list = description + nestedList(contents(view, labels))
    return `<div class="relay-relations">${list}${links ? `<p>${escape(links)}</p>` : ''}${extra}</div>`
  }
  if (!view.sequence) return `<p class="relay-relations">${escape(inventoryOf(view, labels))}</p>${extra}`
  const entries = conversation(view, labels)
  const list = entries.length ? nestedList(entries) : ''
  return `<div class="relay-relations"><p>${escape(members(view, labels).reduce(sentence))}</p>${list}${extra}</div>`
}
