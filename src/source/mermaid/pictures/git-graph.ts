/** Reads a Git graph: its commits, their labels and its branches. */
import { decodeEntities } from '@mermaid-js/core/text'
import {
  parseGitGraph, type GitGraphDocument, type GitStatementNode, type GitTextNode, type GitValue,
} from '@mermaid-js/diagram-gitgraph/language'
import type { Picture, PictureCommit, PictureData } from '../../../contract.js'
import { nameOf } from '../../../picture/git-graph-names.js'
import { pictureTypes } from '../../../picture/kinds.js'
import { thenLines, type Notice } from '../../notices.js'
import { fail } from '../../syntax.mjs'
import { checkSyntax, codeOf, locator, type Locate, type Range } from '../parse.js'
import { pictureText } from '../picture-labels.js'
import { checkCount, trimmed } from '../reading.js'
import { commonRepair, type Problem } from '../repairs.js'
import { readSettings } from '../settings.js'
import { withLabels, type GitCommit, type GitModel } from './git-graph-labels.js'
import { only, pictureGraph, placed, type PictureGraph, type PictureReader } from './graph.js'

/** A Git graph Mermaid accepted. */
interface GitTree {
  document: GitGraphDocument
  model: GitModel
  /** The source with front matter, directives and comments blanked. */
  code: string
  header: Range
  /** By the ID the model has for it. */
  statements: ReadonlyMap<string, GitStatementNode>
  /** Mermaid's warnings, which are all about an ID used again. */
  repeated: readonly Problem[]
  locate: Locate
}

const textLimit = 80
/** Longer than any entity's name by more than a text can have. Reading one letter by letter takes long. */
const endlessEntity = /&[a-z\d]{100}/i
/** Words that end at the first quote of the kind they start with. A name can have no quotes at all. */
const wholeText = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^"'].*)$/s
const isError = ({ severity }: Problem) => severity === 'error'

/** The mistakes that are a name nothing has. */
const unknownNames = new Set([
  'GIT_UNKNOWN_BRANCH', 'GIT_MERGE_UNKNOWN_BRANCH', 'GIT_CHERRY_PICK_UNKNOWN_COMMIT', 'GIT_CHERRY_PICK_NOT_A_PARENT',
])

const repair = (problem: Problem) =>
  commonRepair(problem) ?? 'Write each statement on its own line, as in commit id: "Start".'

/** @throws An error with a diagnostic for a merge, a checkout or a copy Git couldn't do. */
function checkGit(problem: Problem | undefined, locate: Locate) {
  if (!problem?.code.startsWith('GIT_')) return
  const message = problem.message.replace(/\s*\n\s*/g, ' ')
  if (unknownNames.has(problem.code))
    fail('E_REFERENCE', locate(problem.range), message, 'Correct the name, or create it above this line.')
  fail('E_SYNTAX', locate(problem.range), message, 'Correct this line, or remove it.')
}

/** Every name and text of a statement that can be in quotes. */
function valuesOf(node: GitStatementNode): GitValue[] {
  const found = [
    'name' in node && node.name, 'branch' in node && node.branch, 'commitId' in node && node.commitId,
    'message' in node && node.message, 'parent' in node && node.parent, ...('tags' in node ? node.tags : []),
  ]
  return found.filter((value) => !!value)
}

/**
 * Mermaid takes `<b="…">` for HTML wherever its parts are, and turns those double quotes into single ones. A text with
 * one of them then goes on to a later quote, over the statements between.
 *
 * @throws An error with a diagnostic at the first text that goes on after its own quote.
 */
function checkQuotes({ children }: GitGraphDocument, code: string, locate: Locate) {
  const cut = children.flatMap(valuesOf).find(({ range }) => !wholeText.test(code.slice(range.start, range.end)))
  if (cut)
    fail(
      'E_SYNTAX', locate(cut.range), 'Mermaid reads < and = in this text as HTML, and misses where the text ends.',
      'Write &lt; for <, and only single quotes inside double ones.',
    )
}

/** @throws An error with a diagnostic at the first problem Mermaid reports. */
function parseGit(source: string, locate: Locate, options: Picture['options']): GitTree {
  const code = codeOf(source)
  const { ast, model, diagnostics } = parseGitGraph(source, mainBranch(options))
  const header = ast.children.find(({ type }) => type === 'Header')?.range
  const problems = placed(diagnostics, header)
    .map((problem) => ({ ...problem, message: problem.message.replaceAll('`', '') }))
  // First, because a statement inside such a text is missing, and Mermaid blames a later line.
  checkQuotes(ast, code, locate)
  checkGit(problems.find(isError), locate)
  checkSyntax(source, code, locate, problems, repair)
  const statements = new Map(ast.children.map((node) => [node.id, node]))
  return { document: ast, model, code, header: header!, statements, locate,
    repeated: diagnostics.filter(({ code }) => code === 'GIT_DUPLICATE_ID'),
  }
}

/** The settings that decide which names a source can check out, and in what order branches are drawn. */
const mainBranch = ({ mainBranchName, mainBranchOrder }: Picture['options']) => ({
  ...(typeof mainBranchName === 'string' && { mainBranchName }),
  ...(typeof mainBranchOrder === 'number' && { mainBranchOrder }),
})

/** The words as they are seen. Mermaid draws marks and HTML as they are written, and an entity as its character. */
const shown = (written: string) => decodeEntities(written).replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '').trim()

/** @throws An error with a diagnostic at a text of more than 80 characters. */
function readWords({ value, range }: GitValue, { code, locate }: GitTree): string {
  const words = endlessEntity.test(value) ? undefined : shown(value)
  const quote = /["']/.test(code[range.start]) ? 1 : 0
  if (words === undefined || [...words].length > textLimit)
    fail(
      'E_LIMIT', locate({ start: range.start + quote, end: range.end - quote }),
      'Text exceeds ' + textLimit + ' code points.', 'Shorten the text.',
    )
  return words
}

/**
 * Lists the branches as they are drawn.
 * @throws An error with a diagnostic at the thirteenth branch, or at a name that is too long, blank or there already.
 */
function readBranches(tree: GitTree): string[] {
  const { document, model, locate } = tree
  // Only the main branch has no statement.
  const names = new Set(model.branches.filter(({ astId }) => !astId).map(({ name }) => shown(name)))
  for (const node of document.children) {
    if (node.type !== 'Branch') continue
    checkCount(names.size + 1, pictureTypes.gitGraph.limits.branches, 'branches', locate(node.range))
    const name = readWords(node.name, tree)
    const range = locate(node.name.range)
    if (!name) fail('E_UNSUPPORTED', range, 'This branch has no name.', 'Give it a name.')
    if (names.has(name))
      fail('E_UNSUPPORTED', range, `Another branch is called “${name}” too.`, 'Give this branch another name.')
    names.add(name)
  }
  return model.branches.map(({ name }) => shown(name))
}

/** @throws An error with a diagnostic at a later commit with the ID, which takes the place of the copied one. */
function copiedName(id: string, before: readonly PictureCommit[], { model, statements, locate }: GitTree): string {
  const place = model.commits.findIndex((commit) => commit.id === id)
  if (place < before.length) return nameOf(before[place], place)
  const again = statements.get(model.commits[place].astId)!
  const range = locate('commitId' in again && again.commitId ? again.commitId.range : again.range)
  return fail(
    'E_REFERENCE', range, `The ID “${shown(id)}” is used again here, so the commit that was copied is gone.`,
    'Give each commit its own ID.',
  )
}

/** A repeated ID can replace a parent with a later commit. Follow the last surviving one on this branch. */
function parentPlaces(commit: GitCommit, { commits }: GitModel, place: number): number[] {
  const parents = new Set<number>()
  for (const id of commit.parents) {
    const index = commits.findIndex((one) => one.id === id)
    if (index >= 0 && index < place) parents.add(index)
    else {
      const earlier = commits.findLastIndex((one, i) => i < place && one.branch === commit.branch)
      if (earlier >= 0) parents.add(earlier)
    }
  }
  return [...parents]
}

/** Reads one commit without the names and messages Mermaid makes up. */
function readCommit(commit: GitCommit, before: readonly PictureCommit[], tree: GitTree): PictureCommit {
  const node = tree.statements.get(commit.astId)!
  const read = (value: GitValue | undefined) => value && readWords(value, tree)
  const id = node.type === 'Commit' || node.type === 'Merge' ? read(node.commitId) : undefined
  const message = node.type === 'Commit' ? read(node.message) : undefined
  const tags = 'tags' in node ? node.tags.map((tag) => readWords(tag, tree)).filter(Boolean) : []
  const type = commit.customType ?? commit.type
  const written = {
    ...(id && { id }), ...(message && { message }), branch: shown(commit.branch), tags,
    ...(type === 'REVERSE' && { reversed: true as const }),
    ...(type === 'HIGHLIGHT' && { highlighted: true as const }),
  }
  if (node.type === 'Merge') return { ...written, merges: shown(node.branch.value) }
  if (node.type !== 'CherryPick') return written
  return { ...written, copies: copiedName(node.commitId!.value, before, tree) }
}

/**
 * Lists the commits Mermaid draws, in the order they were made.
 * @throws A positioned diagnostic for a graph with nothing to draw, or with too much.
 */
function readCommits(tree: GitTree): PictureCommit[] {
  const { model, statements, header, locate } = tree
  if (!model.commits.length)
    fail('E_UNSUPPORTED', locate(header), 'This Git graph has no commits.', 'Add commit id: "Start".')
  const commits: PictureCommit[] = []
  for (const commit of model.commits) {
    const { range } = statements.get(commit.astId)!
    checkCount(commits.length + 1, pictureTypes.gitGraph.limits.commits, 'commits', locate(range))
    const written = readCommit(commit, commits, tree)
    const parents = parentPlaces(commit, model, commits.length)
    if (commits.length && (parents.length !== 1 || parents[0] !== commits.length - 1)) written.parents = parents
    commits.push(written)
  }
  return commits
}

/** One warning for each ID that is used again, with every place that repeats it. */
function repeatedIds({ document, repeated, locate }: GitTree): Notice[] {
  const ids = new Map(document.children.flatMap((node) =>
    node.type === 'Commit' && node.commitId ? [[node.commitId.range.start, node.commitId.value] as const] : []))
  const places = Map.groupBy(repeated, ({ range }) => ids.get(range.start) ?? '')
  return [...places].map(([id, problems]) => ({
    code: 'W_IGNORED', places: problems.map(({ range }) => locate(range)),
    message: thenLines('Relay draws only the last commit called “' + shown(id) + '”.'),
    repair: 'Give each commit its own ID.',
  }))
}

/** The last title wins, even an empty one, which leaves the title to the front matter. */
function readTitle({ document, locate, code }: GitTree, ignored: Set<string>): string {
  const title = document.children.findLast((node): node is GitTextNode => node.type === 'Title')
  if (!title) return ''
  const range = locate(trimmed(code, title.range.start + 'title'.length, title.range.end))
  return pictureText({ text: title.text, markdown: false, range }, ignored)
}

/** @throws An error with a diagnostic when Mermaid reads something else once each commit has an ID. */
function drawnOf({ document, model, code, header, statements, locate }: GitTree, options: Picture['options']): string {
  const isSaid = ({ type }: GitStatementNode) => /^(?:Title|AccTitle|AccDescr)$/.test(type)
  const drawn = withLabels({
    code: only(code, document.children.filter((node) => !isSaid(node)).map(({ range }) => range)),
    model, statements,
    isBlank: (words) => !shown(words),
    parse(written) {
      const { model, diagnostics } = parseGitGraph(written, mainBranch(options))
      return diagnostics.some(isError) ? undefined : model
    },
  })
  return drawn ?? fail(
    'E_UNSUPPORTED', locate(header), 'Relay can’t give the commits of this Git graph IDs.',
    'Give each commit an ID, and take HTML out of the texts.',
  )
}

function readGitGraph(source: string): PictureGraph {
  const locate = locator(source)
  const settings = readSettings('gitGraph', source, locate)
  const tree = parseGit(source, locate, settings.options)
  const ignored = new Set<string>()
  const { direction } = tree.model
  const data: PictureData = {
    kind: 'gitGraph', ...(direction !== 'LR' && { direction }), branches: readBranches(tree), commits: readCommits(tree),
  }
  return pictureGraph({
    source, header: tree.header, statements: tree.document.children, locate, settings, ignored,
    title: readTitle(tree, ignored), data, drawn: drawnOf(tree, settings.options), warnings: repeatedIds(tree),
  })
}

/** Git graphs. */
export const gitGraph: PictureReader = {
  header: /^gitGraph(?=[\s:]|$)/, name: 'gitGraph', called: 'a Git graph', admitted: true, read: readGitGraph,
}
