/** What a Git graph says: its commits in order, in words. */
import type { PictureCommit, PictureData } from '../../contract.js'
import { nameOf } from '../../picture/git-graph-names.js'
import { joined } from '../../sentences.js'
import { escape } from '../text.js'
import { nestedList, type PictureWords } from './markup.js'

type GitGraph = Extract<PictureData, { kind: 'gitGraph' }>

/** What happened, for someone who sees neither the lines nor the dots. */
function sentence(commit: PictureCommit, place: number): string {
  const { id, message, branch, merges, copies } = commit
  if (merges !== undefined) return `${id ? id + ': ' : ''}${merges} merged into ${branch}`
  if (copies !== undefined) return `${copies} copied to ${branch}`
  const name = id && message && id !== message ? `${id}: ${message}` : nameOf(commit, place)
  return `${name}, on ${branch}`
}

function lineOf(commit: PictureCommit, place: number): string {
  const { tags, reversed, highlighted } = commit
  const tagged = tags.length ? ', tagged ' + tags.join(' and ') : ''
  return sentence(commit, place) + tagged + (highlighted ? ', marked by the author' : '') +
    (reversed ? ', undoes a change' : '')
}

/** Names the branches no commit is on, which are drawn as lines without dots. */
function emptyBranches({ branches, commits }: GitGraph): string {
  const empty = branches.filter((branch) => !commits.some((commit) => commit.branch === branch))
  return empty.length ? `No commits on ${joined(empty)}.` : ''
}

export function gitGraphWords(data: GitGraph): PictureWords {
  const lines = data.commits.map(lineOf)
  const empty = emptyBranches(data)
  return {
    label: 'See it as a list',
    html: nestedList(lines.map((text) => ({ text })), true) + (empty && `<p>${escape(empty)}</p>`),
    spoken: [...lines.map((line) => line + '.'), empty].filter(Boolean).join(' '),
  }
}
