/** Checks that a story is fit for the study: comparable with its reference and silent about its answer. */

/** Size of each reference story in Scenarios.md. A variant may differ by a tenth. */
export const references = {
  rr: { steps: 7, transfers: 10, total: 20500 },
  foreman: { steps: 4, transfers: 8, total: 14900 },
}
const allowedDifference = 0.1
const toolNames = ['relay', 'mermaid', 'cinegram']

function checkSize(facts) {
  // The practice story is not scored, so it has no reference to match.
  if (facts.reference === null) return
  const reference = references[facts.reference]
  if (!reference)
    throw new Error(`Story ${facts.story}: unknown reference "${facts.reference}". Use ${Object.keys(references).join(', ')} or null.`)
  const size = { steps: facts.steps.length, transfers: facts.transfers.length, total: facts.total }
  for (const [measure, expected] of Object.entries(reference)) {
    if (Math.abs(size[measure] - expected) <= expected * allowedDifference) continue
    throw new Error(`Story ${facts.story}: ${measure} is ${size[measure]}, more than 10% from ${expected} in ${facts.reference}.`)
  }
}

/** The page must open on the step after the target, or readers would see the answer without looking for it. */
function checkTarget(facts) {
  const ids = facts.steps.map(({ id }) => id)
  const target = ids.indexOf(facts.target)
  if (target < 0) throw new Error(`Story ${facts.story}: target step "${facts.target}" does not exist. Use one of ${ids.join(', ')}.`)
  if (ids[target + 1] !== facts.opensAfter)
    throw new Error(`Story ${facts.story}: it opens after "${facts.opensAfter}", but must open after the step that follows "${facts.target}".`)
  const involved = facts.transfers
    .filter(({ step }) => step === facts.target)
    .flatMap(({ from, to }) => [facts.participants[from], facts.participants[to]])
  const missing = involved.find((label) => !facts.expected.participants.includes(label))
  const extra = facts.expected.participants.find((label) => !involved.includes(label))
  if (missing || extra)
    throw new Error(`Story ${facts.story}: the expected participants and the "${facts.target}" step differ on ${missing ?? extra}.`)
}

/** Lowercase words with single spaces around them, so only whole words match. */
const asWords = (text) => ` ${text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ')} `

function checkSilence(facts, place, text, secrets) {
  const revealed = secrets.find((secret) => secret && asWords(text).includes(asWords(secret)))
  if (revealed) throw new Error(`Story ${facts.story}: the ${place} "${text}" gives away "${revealed}".`)
}

/** A question has to describe the event, so it may share words with messages but never name who took part. */
function checkWording(facts) {
  const names = [...toolNames, ...Object.values(facts.participants)]
  const events = [...facts.transfers.map(({ label }) => label), ...facts.states.map(({ detail }) => detail)]
  checkSilence(facts, 'question', facts.question, names)
  checkSilence(facts, 'title', facts.title, [...names, ...events])
  for (const page of Object.values(facts.pages)) checkSilence(facts, 'page name', page, [...names, ...events])
}

/**
 * Checks one facts file on its own, before any tool is involved.
 * @throws {Error} When the story's size, target, expected answer, title, question or page names break a study rule.
 */
export function checkStudyRules(facts) {
  checkSize(facts)
  checkTarget(facts)
  checkWording(facts)
}
