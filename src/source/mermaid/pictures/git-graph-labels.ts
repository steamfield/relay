/**
 * Makes the source Mermaid draws a Git graph from. Mermaid gets a short ID for each commit without one, and a tag for
 * each copy without one. What a label or a tag says is written on the drawing later, from the picture's data, so no
 * words have to pass through here. Nothing the author wrote is moved, and only blank tags are left out.
 */
import type { GitStatementNode, GitValue, parseGitGraph } from '@mermaid-js/diagram-gitgraph/language'

/** What a Git graph says, as Mermaid read it. */
export type GitModel = ReturnType<typeof parseGitGraph>['model']
export type GitCommit = GitModel['commits'][number]

/** A Git graph without mistakes, and how to parse the same one with changes. */
export interface UnlabelledGraph {
  /** The source with everything blanked that isn't the header or a statement. */
  code: string
  model: GitModel
  statements: ReadonlyMap<string, GitStatementNode>
  /** Whether nobody would see anything of these words. */
  isBlank(words: string): boolean
  /** Returns nothing when Mermaid finds a mistake. */
  parse(code: string): GitModel | undefined
}

/** One change to the source, where `text` takes the place of what is between two offsets. */
interface Edit {
  start: number
  end: number
  text: string
}

/** The changes to the statement of one commit, and what Mermaid has to read from it then. */
interface Rewritten {
  edits: Edit[]
  /** Left out when Mermaid still makes up the ID. */
  id?: string
  /** How many tags it draws. */
  tags: number
}

/** Finds a short ID nobody has. `taken` has only the author's, because the number is different for each commit. */
function freeId(place: number, taken: ReadonlySet<string>): string {
  let id = String(place + 1)
  while (taken.has(id)) id += '_'
  return id
}

const emptied = (text: string) => text.replace(/[^\r\n]/g, ' ')

/** Takes a blank tag out. A copy keeps an empty one, because Mermaid makes one up for a copy that has none. */
function withoutTag({ range: { start, end } }: GitValue, code: string, isCopy: boolean): Edit {
  if (isCopy) return { start, end, text: code[start] + code[end - 1] + emptied(code.slice(start + 2, end)) }
  const option = code.lastIndexOf('tag:', start)
  return { start: option, end, text: emptied(code.slice(option, end)) }
}

/**
 * Adds an option at the end of a statement. Of two IDs in one statement Mermaid uses the last. The quotes are single
 * because Mermaid pairs double ones across the whole source where it finds something like `<a title="x">`.
 */
const added = ({ range: { end } }: GitStatementNode, option: string, value: string): Edit =>
  ({ start: end, end, text: ` ${option}:'${value}'` })

function rewrite(commit: GitCommit, place: number, graph: UnlabelledGraph, taken: ReadonlySet<string>): Rewritten {
  const node = graph.statements.get(commit.astId)!
  const isCopy = node.type === 'CherryPick'
  const all = 'tags' in node ? node.tags : []
  const blank = all.filter(({ value }) => graph.isBlank(value))
  const edits = blank.map((tag) => withoutTag(tag, graph.code, isCopy))
  const tags = all.length - blank.length
  if (node.type === 'Commit' && !commit.customId) {
    const id = freeId(place, taken)
    return { edits: [...edits, added(node, 'id', id)], id, tags }
  }
  if (isCopy && !all.length) return { edits: [added(node, 'tag', 'copy')], tags: 1 }
  return { edits, tags, ...(commit.customId && { id: commit.id }) }
}

function edited(code: string, edits: readonly Edit[]): string {
  let text = ''
  let done = 0
  for (const { start, end, text: written } of edits) {
    text += code.slice(done, start) + written
    done = end
  }
  return text + code.slice(done)
}

/** A comment inside quotes is blank in `code`, so blanks don't count. */
const seen = (id: string) => id.replace(/\s/g, '')

/** Whether Mermaid reads a commit as it was before, with the ID and the number of tags it was given. */
function isAsMeant(before: GitCommit, now: GitCommit, { id, tags }: Rewritten): boolean {
  const isSameId = id === undefined ? !now.customId : now.customId && seen(now.id) === seen(id)
  return isSameId && now.tags.length === tags && now.branch === before.branch && now.type === before.type &&
    now.customType === before.customType
}

/** Returns the source for Mermaid, or nothing when Mermaid would read something else in it than in the author's. */
export function withLabels(graph: UnlabelledGraph): string | undefined {
  const { commits } = graph.model
  const taken = new Set(commits.filter(({ customId }) => customId).map(({ id }) => id))
  const rewritten = commits.map((commit, place) => rewrite(commit, place, graph, taken))
  const code = edited(graph.code, rewritten.flatMap(({ edits }) => edits))
  const now = graph.parse(code)?.commits
  if (now?.length !== commits.length) return
  return commits.every((commit, place) => isAsMeant(commit, now[place], rewritten[place])) ? code : undefined
}
