/** Works out what can be typed at one place in a document. Never edits it. */
import { oneLine, type DiagramType } from '../contract.js'
import { isWritten, linkBetween } from '../links.js'
import { join, parentOf, readPath, spelledId, spelledPath } from '../paths.js'
import { isOwnPart } from '../parts.js'
import { allowed } from '../source/arguments.mjs'
import type { ParsedView } from '../source/index.js'
import { commandHelp } from './commands.js'
import { argumentsAt, commandAt, viewAt } from './cursor.js'

/** One thing an author can put at the cursor. */
export interface Completion {
  label: string
  /** The text to write in place of `range`, quoted already when an ID needs it. */
  text: string
  kind: 'command' | 'part' | 'step' | 'view' | 'link' | 'value'
  /** The name a reader sees, or what a command does. */
  detail?: string
  /** The offsets of what was typed so far. */
  range: { start: number; end: number }
}

type Choice = Omit<Completion, 'range'>
type Context = NonNullable<ReturnType<typeof viewAt>>

function values(words: string[]): Choice[] {
  return words.map((label) => ({ label, text: label, kind: 'value' }))
}

function fixed(name: string, args: string[], type: DiagramType) {
  if (name === 'relay' && !args.length) return values(['1'])
  if ((name === 'state' || name === 'kind') && args.length === 1) return values(allowed[name])
  if (name === 'step' && args.length === 2) return values(['for'])
  if (name !== 'send') return
  if (args.length === 1) return values(['->'])
  const message = args[3] === 'via' ? 5 : 3
  if (type === 'flowchart' && args.length === message + 1 && args[message].startsWith('"'))
    return values(allowed.send)
}

function part({ id, label }: { id: string; label: string }): Choice {
  return { label: id, text: spelledId(id), detail: oneLine(label), kind: 'part' }
}

function namedParts(view: ParsedView) {
  return view.nodes.filter((node) => !node.generated && !node.mark && node.shape !== 'note' &&
    !(view.type === 'class' && node.shape !== 'square'))
}

function groups(view: ParsedView) {
  return view.groups.filter((group) => !group.generated && !group.region)
}

/** A start or end dot is named after its enclosing state and optional parallel region. */
function endpoint(view: ParsedView, id: string): Choice | undefined {
  const node = view.nodes.find((node) => node.id === id)
  const group = groups(view).find((group) => group.id === id)
  if (!node) return group && part(group)
  if (node.mark !== 'start' && node.mark !== 'end') return part(node)
  const around = view.groups.find((group) => group.id === node.group)
  const path = around?.region ? [around.parent!, String(around.region.index)] : around ? [around.id] : []
  if (!around && [...view.nodes, ...view.groups].some((other) => other.id === node.mark)) return
  const text = [...path, node.mark].map(spelledId).join('.')
  return { ...part(node), label: text, text }
}

function spelledArgument(written: string) {
  return readPath(written)?.map(({ id }) => spelledId(id)).join('.')
}

function sends(view: ParsedView, args: string[]): Choice[] {
  const ends = new Map<string, Choice>()
  const links: Choice[] = []
  const sender = args.length ? spelledArgument(args[0]) : undefined
  const receiver = args.length > 2 ? spelledArgument(args[2]) : undefined
  const state = view.type === 'state'
  for (const edge of view.edges) {
    const from = endpoint(view, edge.from)
    const to = endpoint(view, edge.to)
    if (!from || !to) continue
    if (!args.length) {
      ends.set(from.text, from)
      if (!state) ends.set(to.text, to)
      continue
    }
    if (args[1] !== '->') continue
    const target = sender === from.text ? to : !state && sender === to.text ? from : undefined
    if (!target) continue
    ends.set(target.text, target)
    if (target.text !== receiver || state || !isWritten(edge.id)) continue
    const label = decodeURIComponent(edge.id)
    links.push({ label, text: spelledId(label), kind: 'link' })
  }
  if (!args.length || args.length === 2) return [...ends.values()]
  if (args.length === 3 && links.length) return values(['via'])
  return args.length === 4 && args[3] === 'via' ? links : []
}

function pathChoice(path: string, label: string): Choice {
  const text = spelledPath(path)
  return { label: text, text, kind: 'view', detail: oneLine(label) }
}

function paths({ root, view, document }: Context, name: string, args: string[]) {
  const same = name === 'same'
  const sources = same ? root.views.slice(0, root.views.indexOf(view)) :
    document.roots.filter((run) => run.views[0].pathRange).flatMap((run) => run.views)
  const drawn = new Set(view.nodes.filter((node) => node.outside || node.self)
    .map((node) => node.same ?? join(parentOf(view.path), node.id)))
  const choices: Choice[] = []
  for (const source of sources) {
    if (source.plan || source.picture) continue
    if (!same && !parentOf(source.path)) choices.push(pathChoice(source.path, source.title))
    const local = namedParts(source).filter((node) => isOwnPart(node) && !node.self)
    for (const item of same ? local : [...local, ...groups(source)]) {
      const path = join(source.path, item.id)
      if (same && (path === view.path || drawn.has(path))) continue
      choices.push(pathChoice(path, item.label))
    }
  }
  const used = args.slice(1).map(spelledArgument)
  const system = used[0] && readPath(used[0])?.[0].id
  return choices.filter(({ text }) => !used.includes(text) && (!system || readPath(text)?.[0].id === system))
}

function references(context: Context, name: string, args: string[]): Choice[] {
  const { view } = context
  if (name === 'send') return sends(view, args)
  if (name === 'poster' && !args.length)
    return (view.story?.steps ?? []).map(({ id, caption }) =>
      ({ label: id, text: id, kind: 'step', detail: oneLine(caption) }))
  if (!args.length && ['kind', 'state', 'subtitle', 'rows', 'owner', 'same', 'changes'].includes(name))
    return namedParts(view).filter((node) =>
      (!['kind', 'rows'].includes(name) || ['square', 'round', 'stacked'].includes(node.shape)) &&
      (name !== 'same' || (!node.outside && !node.self))).map(part)
  if ((name === 'same' && args.length === 1) || (name === 'changes' && args.length <= 6))
    return paths(context, name, args)
  if ((name === 'owner' && args.length === 1) || (name === 'rows' && args.length <= 6)) {
    const id = readPath(args[0])?.[0].id
    if (!id) return []
    const peers = namedParts(view).filter((node) =>
      !args.includes(spelledId(node.id)) && linkBetween(view.edges, id, node.id))
    return [...peers.map(part), ...(name === 'owner' ? values(['-']) : [])]
  }
  return []
}

/**
 * Lists what fits at an offset inside a `%%@` line, best first. It reads the rest of the diagram even when
 * the line itself isn't finished. Empty outside a diagram, in prose, and where only free text fits.
 */
export function completionsAt(markdown: string, offset: number): Completion[] {
  const cursor = commandAt(markdown, offset)
  if (!cursor) return []
  const { name, type, range } = cursor
  const commands = commandHelp.filter((command) => command.types.includes(type))
  const start = range.start + 3
  if (offset < start) return []
  if (offset <= range.end)
    return commands.map(({ name, summary }) => ({
      label: name, text: name, detail: summary, kind: 'command', range: { start, end: offset },
    }))
  if (!commands.some((command) => command.name === name)) return []
  const current = argumentsAt(markdown, range.end, offset)
  if (!current) return []
  const choices = fixed(name, current.args, type)
  if (choices) return choices.map((choice) => ({ ...choice, range: current.range }))
  const context = viewAt(markdown, cursor)
  if (!context) return []
  return references(context, name, current.args).map((choice) => ({ ...choice, range: current.range }))
}
