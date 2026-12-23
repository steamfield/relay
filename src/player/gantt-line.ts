/** The line above the system a reader arrived in: which task changes what, and the way back. */
import type { Visit } from './gantt-visit.js'

/** An author's words, which can run from right to left without moving the ones around them. */
function named(tag: string, words: string) {
  const element = document.createElement(tag)
  element.dir = 'auto'
  element.textContent = words
  return element
}

function button(words: string, press: () => void) {
  const element = named('button', words) as HTMLButtonElement
  element.type = 'button'
  element.onclick = press
  return element
}

/** Stands before each name of a list: "Payments, Orders and Email". */
const before = (i: number, count: number) => (i === 0 ? '' : i === count - 1 ? ' and ' : ', ')

/**
 * Makes "Move to the new card provider changes Payments and Card provider, 11 to 22 January", with a button.
 *
 * @param back - Returns to the plan.
 * @param show - Brings a part into sight. It gets the part's ID.
 */
export function line({ task, title }: Visit, back: () => void, show: (part: string) => void): HTMLElement {
  const { name, parts, place, when } = task
  const sentence = document.createElement('div')
  sentence.append(named('strong', name), ' changes ')
  parts.forEach((part, i) => sentence.append(before(i, parts.length), button(part.name, () => show(part.id))))
  if (place) sentence.append(parts.length ? ' in ' : '', named('bdi', place))
  sentence.append(', ' + when)

  const home = button(title ? 'Return to ' + title : 'Return to the plan', back)
  home.className = 'relay-return'

  const visit = document.createElement('div')
  visit.className = 'relay-visit'
  visit.setAttribute('role', 'status')
  visit.tabIndex = -1
  visit.append(sentence, home)
  return visit
}
