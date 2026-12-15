/** Accessible sequence of authored phases and outcomes, common to all conditions. */
const text = (parent, tag, copy) => {
  const element = document.createElement(tag)
  element.textContent = copy
  parent.append(element)
}
const route = ({ from, to, label, tone }, names) =>
  names[from] +
  ' → ' +
  names[to] +
  (label ? ' · ' + label : '') +
  (tone === 'blocked' ? ' (blocked)' : tone === 'attention' ? ' (attention)' : '')

function write([id, field, value, detail], names) {
  const change =
    field === 'owner' ? (value ? 'held by ' + names[value] : 'released') : value + (detail ? ' · ' + detail : '')
  return names[id] + ' ' + change
}

/** Expose original order and distinguish simultaneous and consecutive deliveries. */
export function transcript(parent, steps, names) {
  for (const step of steps) {
    const entry = document.createElement('li')
    text(entry, 'strong', step.caption)
    step.timed.forEach(({ transfers, writes }, index) => {
      const messages = transfers.map((t) => route(t, names))
      const changes = writes.map((w) => write(w, names))
      const prefix = index ? 'Then · ' : ''
      if (messages.length) text(entry, 'p', prefix + messages.join(' / '))
      if (changes.length) text(entry, 'p', changes.join('. ') + '.')
    })
    parent.append(entry)
  }
}

/** Keep all arrivals and the current flight visible while exploring a step. */
export function current(parent, frame, names) {
  parent.replaceChildren()
  for (const trip of frame.outcomes) text(parent, 'div', route(trip, names))
  for (const trip of frame.flights) text(parent, 'div', route(trip, names) + ' · In transit')
}
