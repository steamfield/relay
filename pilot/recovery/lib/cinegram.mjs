/** Compiles Cinegram sources with the pinned binary and reads its timeline back as an account. */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { link } from './account.mjs'

const run = promisify(execFile)
const tools = join(import.meta.dirname, '../../tools')
const launcher = join(tools, 'node_modules/cinegram/bin/cinegram.js')
/** Starts this close together belong to the same turn. */
const sameTurnMs = 50

/**
 * Downloads the binary on first use and checks it against the recorded digest.
 * @throws {Error} When the launcher fails or the binary is not the recorded one.
 */
export async function findCinegram() {
  const recorded = JSON.parse(await readFile(join(tools, 'cinegram.json'), 'utf8'))
  try {
    await run(process.execPath, [launcher, 'version'])
  } catch (cause) {
    throw new Error(`Cinegram did not start from ${launcher}. Run npm run pilot:tools. ${cause.message}`, { cause })
  }
  const cache = process.env.CINEGRAM_CACHE_DIR ?? join(homedir(), '.cinegram/bin')
  const binary = join(cache, `v${recorded.version}`, recorded.asset)
  const digest = createHash('sha256').update(await readFile(binary)).digest('hex')
  if (digest !== recorded.sha256)
    throw new Error(`${recorded.asset} has sha256 ${digest}, but pilot/tools/cinegram.json records ${recorded.sha256}.`)
  return binary
}

/** Numbers flows by departure, so flows that leave together share a turn. */
function withTurns(flows) {
  let turn = 0
  let turnStart = -Infinity
  return flows
    .toSorted((a, b) => a.depart - b.depart)
    .map((flow) => {
      if (flow.depart - turnStart > sameTurnMs) {
        turn += 1
        turnStart = flow.depart
      }
      return { ...flow, turn }
    })
}

function accountOf({ nodes, groups, edges, scenarios: [scenario] }) {
  const flows = scenario.steps.flatMap(({ id, tracks = [] }) =>
    tracks
      .filter(({ kind }) => kind === 'flow')
      .map(({ from, to, label, status, start, end }) => ({
        step: id, from, to, label, refused: status === 'fail', depart: start, arrive: end,
      })),
  )
  const members = (group) => nodes.filter((node) => node.group === group).map(({ id }) => id)
  return {
    title: scenario.name,
    participants: Object.fromEntries(nodes.map(({ id, label }) => [id, label])),
    groups: Object.fromEntries(groups.map(({ id, label }) => [label, members(id)])),
    links: edges.map(({ from, to }) => link(from, to)),
    transfers: withTurns(flows),
    steps: scenario.steps.map(({ id, name, start, end }) => ({ id, caption: name, start, end })),
    states: scenario.persistent.map(({ start, target, value, label }) => ({ at: start, node: target, state: value, badge: label })),
    total: scenario.duration,
    opensAt: scenario.poster,
  }
}

/**
 * Compiles cinegram.dgm at `file` and returns its figure and account.
 * @throws {Error} When Cinegram reports an error or a warning, quoting its message.
 */
export async function drawCinegram(binary, { story, file }) {
  try {
    await run(binary, ['lint', '--strict', file])
    const { stdout } = await run(binary, ['compile', file])
    const timeline = JSON.parse(stdout)
    // Compiled timelines are named after their file, which would put the tool's name on the page.
    timeline.root = timeline.views[0].id = 'story'
    const data = JSON.stringify(timeline).replaceAll('<', '\\u003c')
    const figure = `<div id="player"></div>\n<script type="application/json" id="timeline">${data}</script>`
    return { figure, account: accountOf(timeline.views[0]) }
  } catch (cause) {
    throw new Error(`Story ${story}: cinegram.dgm failed. ${cause.stdout || cause.stderr || cause.message}`, { cause })
  }
}

/** Writes the player files Cinegram ships for use inside another page. */
export async function writePlayerKit(binary, directory) {
  await run(binary, ['assets', '-o', directory])
}
