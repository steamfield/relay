/**
 * The stories of research-archive:mocks/032/state.html and research-archive:mocks/032/state-regions.html: their sources, and where the order is
 * once each step has settled. `scene` plays the second in the mock's own places.
 */
import { scene as still, source as regions, view as regionsView } from './state-regions-fixtures.mjs'

/** An order that is paid, shipped and delivered, one thing at a time. */
export const order = `stateDiagram-v2
  direction LR
  placed : Placed
  paid : Paid
  packing : Packing
  moving : On its way
  delivered : Delivered
  refunded : Refunded
  state check <<choice>>
  [*] --> placed
  placed --> paid : card approved
  paid --> check
  check --> Shipping : in stock
  check --> refunded : sold out
  state Shipping {
    [*] --> packing
    packing --> moving
  }
  Shipping --> delivered : arrives
  delivered --> [*]
  refunded --> [*]
  %%@relay 1
  %%@step place "The order comes in"
  %%@send start -> placed
  %%@step pay "The card is approved, so the order is paid"
  %%@send placed -> paid "card approved"
  %%@step pack "It’s in stock, so it goes to the warehouse"
  %%@send paid -> check
  %%@then
  %%@send check -> Shipping "in stock"
  %%@step deliver "The parcel leaves and arrives"
  %%@send packing -> moving
  %%@then
  %%@send Shipping -> delivered "arrives"
`

/** The words, what is current and what each step travels, phase by phase. Relay adds the sends marked with +. */
export const orderSteps = [
  { id: 'place', words: 'Now: Placed', now: ['placed'], phases: [['start of diagram>placed']] },
  { id: 'pay', words: 'Now: Paid', now: ['paid'], phases: [['placed>paid']] },
  {
    id: 'pack',
    words: 'Now: Packing',
    now: ['packing', 'Shipping'],
    phases: [['paid>check'], ['check>Shipping'], ['+start of Shipping>packing']],
  },
  { id: 'deliver', words: 'Now: Delivered', now: ['delivered'], phases: [['packing>moving'], ['Shipping>delivered']] },
]

/** An order that is charged and packed at once, and then is in two regions at once. */
export const source = regions + `  %%@relay 1
  %%@step place "The order comes in"
  %%@send start -> placed
  %%@step prepare "Packed, but the card isn’t charged yet"
  %%@send placed -> check
  %%@then
  %%@send check -> split "in stock"
  %%@then
  %%@send packing -> meet
  %%@step ship "The parcel leaves, and the invoice is due"
  %%@send charging -> meet
  %%@then
  %%@send meet -> Shipping
  %%@step deliver "It arrives, and the order is done"
  %%@send moving -> door
  %%@send due -> sent
  %%@then
  %%@send Shipping -> delivered "arrives"
  %%@then
  %%@send delivered -> end
`

export const steps = [
  { id: 'place', words: 'Now: Placed', now: ['placed'], joins: [], phases: [['start of diagram>placed']] },
  {
    id: 'prepare',
    words: 'Now: Charging',
    now: ['charging'],
    joins: [{ id: 'meet', here: 1, of: 2 }],
    phases: [['placed>check'], ['check>split'], ['+split>charging', '+split>packing'], ['packing>meet']],
  },
  {
    id: 'ship',
    words: 'Now: On its way and Invoice due',
    now: ['moving', 'due', 'Shipping'],
    joins: [],
    phases: [['charging>meet'], ['meet>Shipping'], ['+start of Shipping 1>moving', '+start of Shipping 2>due']],
  },
  {
    id: 'deliver',
    words: 'Now: finished',
    now: ['end of diagram'],
    joins: [],
    phases: [['moving>door', 'due>sent'], ['Shipping>delivered'], ['delivered>end of diagram']],
  },
]

const captions = {
  place: 'The order comes in',
  prepare: 'Packed, but the card isn’t charged yet',
  ship: 'The parcel leaves, and the invoice is due',
  deliver: 'It arrives, and the order is done',
}
/** What the text version says about each step. A choice, a split and a join are called by what led there. */
const events = {
  place: ['Start → Placed'],
  prepare: [
    'Placed → one or the other', 'Placed → all of them start · in stock',
    'Placed → Charging', 'Placed → Packing', 'Packing → waits for all of them',
  ],
  ship: [
    'Charging → waits for all of them', 'Charging and Packing → Shipping',
    'Start of Shipping → On its way', 'Start of Shipping → Invoice due',
  ],
  deliver: ['On its way → At the door', 'Invoice due → Invoice sent', 'Shipping → Delivered · arrives', 'Delivered → End'],
}
/** What a phone shows: what a step travels between, everything in a composite state it enters or leaves, and their notes. */
const shown = {
  place: ['placed', 'start of diagram', 'note 1'],
  prepare: ['placed', 'charging', 'packing', 'check', 'split', 'meet', 'note 1'],
  ship: ['charging', 'moving', 'door', 'due', 'sent', 'meet', 'start of Shipping 1', 'start of Shipping 2'],
  deliver: [
    'moving', 'door', 'due', 'sent', 'delivered', 'start of Shipping 1', 'start of Shipping 2', 'end of diagram', 'note 2',
  ],
}

/** Builds the timeline that `phases` stands for. Every phase takes 700 ms, and nothing is written. */
export function storyOf({ nodes, edges }, steps, captions = {}) {
  const idle = { state: 'idle', detail: '', owner: null }
  const checkpoint = Object.fromEntries(nodes.map(({ id }) => [id, idle]))
  let start = 0
  const played = steps.map(({ id, phases }) => {
    const timed = phases.map((keys, i) => ({
      depart: start + i * 700,
      arrive: start + (i + 1) * 700,
      transfers: keys.map((written) => {
        const key = written.replace('+', '')
        const { from, to } = edges.find((edge) => edge.id === key)
        return { from, to, key, reverse: false, label: '', tone: '', length: 1 }
      }),
      writes: [],
    }))
    const settleAt = start + phases.length * 700
    const step = {
      id, caption: captions[id] ?? id, start, settleAt, end: start + Math.max(3200, phases.length * 700 + 1500),
      checkpoint, timed,
    }
    start = step.end
    return step
  })
  return { total: start, poster: played[0].settleAt, steps: played }
}

/** The prepared story, as a published page carries it. */
export const scene = {
  ...still,
  story: storyOf(regionsView, steps, captions),
  focus: steps.map(({ id, phases }) => ({
    nodes: shown[id],
    routes: phases.flat().map((key) => key.replace('+', '')).sort(),
    steps: [id],
  })),
  transcript: steps.map(({ id, words }) => ({ id, caption: captions[id], events: events[id], outcome: words })),
}
