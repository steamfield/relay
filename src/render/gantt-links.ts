/** Where the tasks of a plan lead, and the element that takes a reader there. */
import type { ViewTies } from '../contract.js'
import { escape } from './text.js'

/** The address of each task that leads somewhere, by the ID of the task. Every other task only says what it changes. */
export type TaskAddresses = ReadonlyMap<string, { to: string; href: string }>

/** Reads the addresses out of a figure's ties. A task whose target isn't on the page has none. */
export const addressesOf = ({ links = [] }: ViewTies = {}): TaskAddresses =>
  new Map(links.flatMap(({ task, to, figureId }) =>
    figureId === undefined ? [] : [[task, { to, href: '#' + figureId }] as const]))

/**
 * Writes a link around markup that is already escaped, or returns undefined for a task that leads nowhere.
 * @param attributes - What only the drawing or only the text version has.
 */
export function taskLink(addresses: TaskAddresses, task: string, markup: string, attributes = ''): string | undefined {
  const address = addresses.get(task)
  if (!address) return undefined
  const { to, href } = address
  return `<a data-task="${escape(task)}" data-relay-to="${escape(to)}" href="${escape(href)}"${attributes}>${markup}</a>`
}
