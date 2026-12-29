/** Enhance trusted, precompiled figures. This entry has no Markdown or layout dependency. */
import { failure, success, type Result } from '../contract.js'
import { attach } from '../player/index.js'
import { isFull, showFull } from '../player/scope.js'
import type { Checkpoint, Controller } from '../player/types.js'
import { attachExplorer, type History } from '../explorer/index.js'
import { readOptions } from '../read-options.js'

export { loadPlayers } from '../player/playable.js'

export interface Selection {
  path?: string
  step?: string
}
export interface Current {
  element: HTMLElement
  path: string
  step?: string
  player?: Controller
}
/** The whole reading position of one root, for a copy rebuilt from the same source. */
export interface Position {
  steps: Map<string, string>
  history?: History
  checkpoint?: Checkpoint
  /** A figure on its own shows its whole map on a phone. The history has this for every view. */
  full?: boolean
}
export interface Mounted {
  current(index?: number): Current | undefined
  destroy(): void
}

/**
 * Tracks the view and playback position of one figure or connected diagram.
 *
 * @param change - Called with true when a reader used the diagram, and with false when only its playback moved on.
 */
export function enhance(
  element: HTMLElement,
  selection: Selection,
  change: (used: boolean) => void,
  position?: Position,
) {
  const figure = element.matches('figure,[data-relay-root]')
    ? element
    : element.querySelector<HTMLElement>(':scope > [data-relay-root], :scope > figure')
  if (!figure) return failure('E_PAYLOAD', 'Missing diagram.', 'Rebuild the article.')
  const result = figure.hasAttribute('data-relay-root')
    ? attachExplorer(figure, { path: selection.path }, position?.history)
    : attach(figure, { checkpoint: position?.checkpoint })
  if (!result.ok) return result
  const controller = result.value
  if (position?.full) showFull(figure)
  const path = () => ('current' in controller ? controller.current() : 'diagram')
  const player = () => ('player' in controller ? controller.player() : controller)
  const steps = new Map(position?.steps)
  // A restored position already holds the cursor, which can differ from the step chosen for export.
  if (!position && selection.step && (!selection.path || selection.path === path()) && player()?.select(selection.step).ok)
    steps.set(path(), selection.step)
  const events = new AbortController()
  element.addEventListener('keydown', (event) => {
    if (event.key !== ' ' || event.defaultPrevented || event.repeat) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const link = event.target
    if (!(link instanceof HTMLAnchorElement) || !link.matches('[data-task][data-relay-to][href]')) return
    event.preventDefault()
    link.click()
  }, { signal: events.signal })
  for (const type of ['click', 'focusin', 'relay-view', 'relay-select']) {
    element.addEventListener(
      type,
      (event) => {
        if (type === 'relay-select' && event instanceof CustomEvent) {
          const step = event.detail?.step
          if (typeof step === 'string') steps.set(path(), step)
          else if (step === null) steps.delete(path())
        }
        change(type !== 'relay-select')
      },
      // A click on a task opens another diagram, which has to be the last one to say it's in use.
      { signal: events.signal, capture: type === 'click' },
    )
  }
  return success({
    element,
    current: (): Current => ({ element, path: path(), step: steps.get(path()), player: player() }),
    position(): Position {
      if ('history' in controller) return { steps: new Map(steps), history: controller.history() }
      controller.pause()
      return { steps: new Map(steps), checkpoint: controller.snapshot(), full: isFull(figure, position?.full) }
    },
    destroy() {
      events.abort()
      controller.destroy()
    },
  })
}

export type Instance = Extract<ReturnType<typeof enhance>, { ok: true }>['value']
type Start = Selection & { rootIndex?: number; selections?: Selection[] }
const mounted = new WeakSet<HTMLElement>()
export function mountArticle(container: HTMLElement, options: Start = {}): Result<Mounted> {
  if (typeof HTMLElement === 'undefined' || !(container instanceof HTMLElement))
    return failure(
      'E_INPUT',
      'Expected an article element.',
      'Pass a Relay article.',
    )
  if (mounted.has(container))
    return failure('E_LIFECYCLE', 'Already mounted.', 'Destroy the previous session first.')
  const checked = readOptions(options, ['path', 'rootIndex', 'step', 'selections'])
  if (!checked.ok) return checked
  const { rootIndex = 0, selections, path, step } = checked.value
  const entries = [
    ...container.querySelectorAll<HTMLElement>('[data-relay-block], [data-relay-root], figure.relay-figure'),
  ].filter((e) => !e.parentElement?.closest('[data-relay-root],[data-relay-block]'))
  if (
    !Number.isSafeInteger(rootIndex) ||
    rootIndex < 0 ||
    rootIndex >= Math.max(1, entries.length) ||
    (selections !== undefined && !Array.isArray(selections))
  )
    return failure('E_INPUT', 'Invalid article selection.', 'Choose an existing root.')
  let active = rootIndex
  const instances: Instance[] = []
  function destroy() {
    for (const instance of instances.splice(0)) instance.destroy()
    mounted.delete(container)
  }
  mounted.add(container)
  for (const [i, element] of entries.entries()) {
    const selected = readOptions<Selection>(selections?.[i] ?? (i === rootIndex ? { path, step } : {}), [
      'path',
      'step',
    ])
    if (
      !selected.ok ||
      [selected.value.path, selected.value.step].some((x) => x !== undefined && typeof x !== 'string')
    ) {
      destroy()
      return failure('E_INPUT', 'Invalid view or step.', 'Use its identifier.')
    }
    const result = enhance(element, selected.value, (used) => {
      if (used) active = i
      else if (active !== i) return
      container.dispatchEvent(new Event('relay-change', { bubbles: true }))
    })
    if (!result.ok) {
      destroy()
      return result
    }
    instances.push(result.value)
  }
  return success({
    current: (index = active) => (Number.isSafeInteger(index) ? instances[index]?.current() : undefined),
    destroy,
  })
}
