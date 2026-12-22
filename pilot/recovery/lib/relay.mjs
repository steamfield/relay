/** Compiles a Relay source into a figure and the account of what it shows. */
import { prepareDocument } from 'relay-diagrams/publish'
import { badge, link } from './account.mjs'

function transfersOf(story) {
  const sending = story.steps
    .flatMap((step) => step.timed.map((phase) => ({ ...phase, step: step.id })))
    .filter(({ transfers }) => transfers.length)
  return sending.flatMap(({ step, depart, arrive, transfers }, index) =>
    transfers.map(({ from, to, label, tone }) => ({
      step, turn: index + 1, from, to, label, refused: tone === 'blocked', depart, arrive,
    })),
  )
}

/** Lists each status line at the moment it changes, starting with what is shown at time zero. */
function statesOf(scene, labels) {
  const phases = scene.story.steps.flatMap(({ timed }) => timed)
  const writes = phases.flatMap(({ writes }) => writes)
  const lockable = new Set(writes.filter(([, field]) => field === 'owner').map(([id]) => id))
  const status = Object.fromEntries(
    scene.nodes.map(({ id }) => [id, { state: 'idle', detail: '', holder: lockable.has(id) ? null : undefined }]),
  )
  const shown = (at, node) => ({ at, node, state: status[node].state, badge: badge(status[node]) })
  const written = new Set(writes.map(([id]) => id))
  const states = [...written].map((id) => shown(0, id))
  for (const { arrive, writes } of phases) {
    for (const [id, field, value, detail] of writes) {
      if (field === 'owner') status[id].holder = value && labels[value]
      else Object.assign(status[id], { state: value, detail })
    }
    for (const id of new Set(writes.map(([id]) => id))) states.push(shown(arrive, id))
  }
  return states
}

function accountOf(scene, title) {
  const participants = Object.fromEntries(scene.nodes.map(({ id, label }) => [id, label]))
  return {
    // The figure itself has no title. The page supplies it.
    title,
    participants,
    groups: Object.fromEntries(scene.groups.map(({ label, nodes }) => [label, nodes])),
    links: scene.edges.map(({ from, to }) => link(from, to)),
    transfers: transfersOf(scene.story),
    steps: scene.story.steps,
    states: statesOf(scene, participants),
    total: scene.story.total,
    opensAt: scene.story.poster,
  }
}

/**
 * Compiles relay.md and returns its figure and account.
 * @throws {Error} When the document does not compile or has no story.
 */
export async function drawRelay({ story, source, title }) {
  const prepared = await prepareDocument(source, { instanceId: 'story', theme: 'light', strict: true })
  if (!prepared.ok) {
    const [{ message, range, cause }] = prepared.diagnostics
    throw new Error(`Story ${story}: relay.md line ${range?.line ?? 'unknown'} failed. ${message}`, { cause })
  }
  const [root] = prepared.value.roots
  if (!root?.views[0].scene.story) throw new Error(`Story ${story}: relay.md needs a diagram with steps.`)
  return { figure: root.html, account: accountOf(root.views[0].scene, title) }
}
