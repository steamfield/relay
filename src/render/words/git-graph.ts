/** What a Git graph says: its commits in order, in words. */
import type { PictureCommit, PictureData } from '../../contract.js'
import { nameOf } from '../../picture/arrange/git-graph-names.js'
import { nestedList, type PictureWords } from './markup.js'

/** What happened, for someone who sees neither the lines nor the dots. */
function sentence(commit: PictureCommit, place: number): string {
  const { id, message, branch, merges, copies } = commit
  if (merges !== undefined) return `${id ? id + ': ' : ''}${merges} merged into ${branch}`
  if (copies !== undefined) return `${copies} copied to ${branch}`
  const name = id && message && id !== message ? `${id}: ${message}` : nameOf(commit, place)
  return `${name}, on ${branch}`
}

function lineOf(commit: PictureCommit, place: number): string {
  const { tags, reversed } = commit
  const tagged = tags.length ? ', tagged ' + tags.join(' and ') : ''
  return sentence(commit, place) + tagged + (reversed ? ', undone' : '')
}

export function gitGraphWords({ commits }: Extract<PictureData, { kind: 'gitGraph' }>): PictureWords {
  const lines = commits.map(lineOf)
  return {
    label: 'See it as a list',
    html: nestedList(lines.map((text) => ({ text })), true),
    spoken: lines.map((line) => line + '.').join(' '),
  }
}
