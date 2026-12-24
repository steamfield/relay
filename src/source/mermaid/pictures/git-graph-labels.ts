/**
 * Gives Mermaid the labels and tags it would otherwise make up, by adding to the author's own statements. Nothing the
 * author wrote is moved or replaced.
 */
import type { GitCommitNode, GitStatementNode, parseGitGraph } from '@mermaid-js/diagram-gitgraph/language'

/** What a Git graph says, as Mermaid read it. */
export type GitModel = ReturnType<typeof parseGitGraph>['model']
export type GitCommit = GitModel['commits'][number]

/** An option for the end of a statement. Of two IDs in one statement Mermaid uses the last. */
interface Addition {
  /** Where the statement ends. */
  at: number
  /** The commit it's for, by its place in the model. */
  place: number
  option: 'id' | 'tag'
  /** What Mermaid reads from `quoted`. */
  value: string
  quoted: string
}

/** A Git graph without mistakes, and how to parse the same one with additions. */
export interface UnlabelledGraph {
  /** The source with everything blanked that isn't the header or a statement. */
  code: string
  model: GitModel
  statements: ReadonlyMap<string, GitStatementNode>
  /** Returns nothing when Mermaid finds a mistake. */
  parse(code: string): GitModel | undefined
}

/** Writes words as Mermaid reads them. When they have both kinds of quotes, the double ones go. */
function quoted(words: string): string {
  const text = words.replaceAll('\\', '\\\\')
  if (!text.includes('"')) return `"${text}"`
  return text.includes("'") ? `"${text.replaceAll('"', '')}"` : `'${text}'`
}

/** What Mermaid reads from the result of `quoted`. */
const kept = (words: string) => (words.includes('"') && words.includes("'") ? words.replaceAll('"', '') : words)

/** Finds an ID nobody has, for a commit that shows its message or nothing. Blanks at the end of an ID aren't seen. */
function freeId({ message }: GitCommitNode, code: string, taken: Set<string>) {
  const words = message?.value.trim() ? message : undefined
  const literal = words ? code.slice(words.range.start, words.range.end) : '" "'
  const value = words?.value ?? ' '
  let blanks = ''
  while (taken.has(value + blanks)) blanks += ' '
  taken.add(value + blanks)
  return { value: value + blanks, quoted: literal.slice(0, -1) + blanks + literal.slice(-1) }
}

/** What a commit's label says in the source, or "Commit 3" for one without a label. */
function nameOf(commit: GitCommit, place: number, statements: UnlabelledGraph['statements']): string {
  if (commit.customId && commit.id.trim()) return commit.id.trim()
  const node = statements.get(commit.astId)
  const message = node?.type === 'Commit' ? node.message?.value.trim() : undefined
  return message || 'Commit ' + (place + 1)
}

/** Lists what to add, in source order. IDs an author wrote are taken first, because cherry-picks name them. */
function additionsTo({ code, model, statements }: UnlabelledGraph): Addition[] {
  const written = [...statements.values()].flatMap((node) =>
    (node.type === 'Commit' || node.type === 'Merge') && node.commitId ? [node.commitId.value] : [])
  const taken = new Set(written)
  return model.commits.flatMap((commit, place): Addition[] => {
    const node = statements.get(commit.astId)!
    const at = node.range.end
    if (node.type === 'Commit' && !commit.customId)
      return [{ at, place, option: 'id', ...freeId(node, code, taken) }]
    if (node.type !== 'CherryPick' || node.tags.length) return []
    const source = model.commits.findIndex(({ id }) => id === node.commitId?.value)
    const value = kept('Copy of ' + nameOf(model.commits[source], source, statements))
    return [{ at, place, option: 'tag', value, quoted: quoted(value) }]
  })
}

/**
 * Writes the same words without what Mermaid looks for across a whole source: tags such as `<a title="x">`, whose
 * quotes it changes, and lines that start with `%%`. It draws an entity as its character.
 */
function plain(addition: Addition): Addition {
  const value = kept(addition.value)
    .replace(/[\r\n]+/g, ' ').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('=', '&equals;')
  return { ...addition, value, quoted: quoted(value) }
}

function added(code: string, additions: readonly Addition[]): string {
  let text = ''
  let end = 0
  for (const { at, option, quoted } of additions) {
    text += `${code.slice(end, at)} ${option}:${quoted}`
    end = at
  }
  return text + code.slice(end)
}

/** What has to stay as it was. A comment inside quotes is blank in `code`, so blanks count as one. */
const looks = ({ id, branch, type, customType, tags }: GitCommit) =>
  JSON.stringify([id, branch, type, customType, tags]).replace(/(?:\s|\\[nrt])+/g, ' ')

/** Whether Mermaid reads the additions as they were meant and everything else as it was. */
function isAsMeant(before: GitModel, after: GitModel | undefined, additions: readonly Addition[]): boolean {
  if (after?.commits.length !== before.commits.length) return false
  const meant = new Map(additions.map((addition) => [addition.place, addition]))
  return before.commits.every((commit, place) => {
    const now = after.commits[place]
    const addition = meant.get(place)
    const isMadeUp = !commit.customId && addition?.option !== 'id'
    const id = addition?.option === 'id' ? addition.value : isMadeUp ? now.id : commit.id
    const tags = addition?.option === 'tag' ? [addition.value] : commit.tags
    return now.customId !== isMadeUp && looks(now) === looks({ ...commit, id, tags })
  })
}

/**
 * Returns the source for Mermaid, where a commit without an ID is labelled with its message or with blanks, and the tag
 * of a copy says what it copies. Nothing is returned when Mermaid would read an addition as something else.
 */
export function withLabels(graph: UnlabelledGraph): string | undefined {
  const additions = additionsTo(graph)
  for (const attempt of [additions, additions.map(plain)]) {
    const code = added(graph.code, attempt)
    if (isAsMeant(graph.model, graph.parse(code), attempt)) return code
  }
}
