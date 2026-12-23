/** Finds the places where a plan names parts of a diagram, including its own run. */
import type { Document, Root } from '../markdown/index.js'
import { idsIn, join, segment, spelledId } from '../paths.js'
import type { Mention } from './mentions.js'

/** Returns every mention of a part of `run` in the `%%@changes` of the whole document, in source order. */
export function changesMentions(document: Document, run: Root): Mention[] {
  if (!run.views[0].pathRange) return []
  const mentions: Mention[] = []
  const paths = document.roots
    .flatMap((root) => root.views)
    .flatMap((view) => view.requested ?? [])
    .flatMap((request) => request.paths)
  for (const { segments: [diagram, ...parts] } of paths) {
    if (segment(diagram.id) !== run.path) continue
    let view = run.path
    for (const { id, range } of parts) {
      // A changes path names the original. The compiler refuses paths to borrowed parts.
      const part = join(view, id)
      mentions.push({ syntax: 'command', view, id, part, range })
      view = part
    }
  }
  return mentions.sort((a, b) => a.range.start - b.range.start)
}

/** Checks an erroneous fence for a plan that may have failed before it could supply its requests. */
export function namesRun(body: string, run: Root): boolean {
  if (!run.views[0].pathRange) return false
  const [id] = idsIn(run.path)
  // Even a plain ID can be quoted. Only the first segment needs to be complete.
  const names = [spelledId(id), JSON.stringify(id)]
  for (const [, line] of body.matchAll(/^[ \t]*%%@changes[ \t]+([^\r\n]*)/gm)) {
    // Commas and brackets are errors here, but the path beside one still has to be found.
    const words = line.match(/(?:"(?:[^"\\]|\\.)*"|[^"\s,()[\]])+/g) ?? []
    const [first = '', ...paths] = words
    if (paths.some((path) => names.some((name) => path === name || path.startsWith(name + '.')))) return true
    // The first word is the task, unless the author forgot it.
    if (!paths.length && names.some((name) => first.startsWith(name + '.'))) return true
  }
  return false
}
