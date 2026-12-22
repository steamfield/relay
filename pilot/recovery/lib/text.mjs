/** Reads the text shown beside every tool's figure and checks that it states all the facts. */

/**
 * Splits a story's text into its introduction and one entry per step.
 * @throws {Error} When a line is neither the introduction nor a numbered step with a bold caption.
 */
export function parseText(story, markdown) {
  const [intro, ...lines] = markdown.split('\n').filter((line) => line.trim())
  const steps = lines.map((line, index) => {
    const [, number, caption, body] = line.match(/^(\d+)\. \*\*(.+)\.\*\* (.+)$/) ?? []
    if (Number(number) !== index + 1)
      throw new Error(`Story ${story}: text.md needs "${index + 1}. **Caption.** What happens." but has "${line}".`)
    return { caption, body }
  })
  return { intro, steps }
}

/** A detail already describes running work, so the word itself is only needed without one. */
const stateWords = { idle: /idle|free/i, waiting: /wait/i, done: /done/i, failed: /failed/i }

function statusPhrases({ state, detail, holder }, participants) {
  const phrases = [stateWords[state] ?? detail ?? 'running']
  if (detail) phrases.push(detail)
  if (state === 'running' && !detail) phrases.push('running')
  if (holder === 'nobody') phrases.push('free')
  else if (holder) phrases.push(`held by ${participants[holder]}`)
  return phrases
}

function requirePhrases(facts, place, passage, phrases) {
  for (const phrase of phrases) {
    const stated = phrase instanceof RegExp ? phrase.test(passage) : passage.toLowerCase().includes(phrase.toLowerCase())
    if (!stated) throw new Error(`Story ${facts.story}: ${place} of text.md does not state ${phrase}.`)
  }
}

function stepPhrases(facts, step) {
  const { participants } = facts
  const transfers = facts.transfers.filter((transfer) => transfer.step === step.id)
  const states = facts.states.filter(({ at }) => at > 0 && at >= step.start && at < step.end)
  return [
    ...transfers.flatMap(({ from, to, label, refused }) => [
      participants[from],
      participants[to],
      label,
      ...(refused ? ['refused'] : []),
    ]),
    ...states.flatMap((status) => [participants[status.node], ...statusPhrases(status, participants)]),
  ]
}

/**
 * Checks that the shared text states every transfer and status, including those a tool cannot draw.
 * @throws {Error} When a step is missing, has another caption or leaves out a fact.
 */
export function checkText(facts, { intro, steps }) {
  if (steps.length !== facts.steps.length)
    throw new Error(`Story ${facts.story}: text.md has ${steps.length} steps, the facts have ${facts.steps.length}.`)
  const opening = facts.states.filter(({ at }) => at === 0)
  requirePhrases(facts, 'the introduction', intro, opening.flatMap((status) => statusPhrases(status, facts.participants)))
  for (const [index, step] of facts.steps.entries()) {
    const place = `step ${index + 1}`
    if (steps[index].caption !== step.caption)
      throw new Error(`Story ${facts.story}: ${place} of text.md is captioned "${steps[index].caption}", the facts say "${step.caption}".`)
    requirePhrases(facts, place, steps[index].body, stepPhrases(facts, step))
  }
}
