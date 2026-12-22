/** Builds the study images, public schedule and moderator key as one set. */
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { capture, renderers } from './capture.mjs'
import { ballots, comparisons, imageId, plainGraph } from './plan.mjs'

async function renderGroup(browser, directory, { graph, width, file, heading }, key) {
  try {
    const source = plainGraph(await readFile(file, 'utf8'), heading)
    const ids = []
    for (const renderer of Object.keys(renderers)) {
      const id = imageId(graph, width, renderer)
      await capture(browser, renderer, source, width, `${directory}/images/${id}.png`)
      key[id] = { renderer, graph, width }
      ids.push(id)
    }
    return { graph, width, ids }
  } catch (cause) {
    throw new Error(`Cannot build ${graph}.${width} ballot from ${file}: ${cause.message}`, { cause })
  }
}

async function stage(directory, cases) {
  await mkdir(`${directory}/images`)
  const groups = []
  const key = {}
  const browser = await chromium.launch()
  try {
    for (const comparison of cases) groups.push(await renderGroup(browser, directory, comparison, key))
  } finally {
    await browser.close()
  }
  await writeFile(`${directory}/orders.js`, `/** Drawing order for each ballot. */\nconst orders = ${JSON.stringify(ballots(groups), null, 2)}\n`)
  await writeFile(`${directory}/ballots.json`, JSON.stringify(key, null, 2) + '\n')
}

async function publish(directory) {
  await mkdir('pilot/moderator', { recursive: true })
  const changes = []
  try {
    for (const name of ['images', 'orders.js', 'ballots.json']) {
      const target = name === 'ballots.json' ? 'pilot/moderator/ballots.json' : `pilot/ballots/${name}`
      const backup = `${directory}/old-${name}`
      if (existsSync(target)) {
        await rename(target, backup)
        changes.push(() => rename(backup, target))
      }
      await rename(`${directory}/${name}`, target)
      changes.push(() => rm(target, { recursive: true }))
    }
  } catch (cause) {
    for (const undo of changes.reverse()) await undo()
    throw new Error('Cannot replace pilot/ballots images, orders.js and moderator/ballots.json.', { cause })
  }
}

async function build(cases) {
  const directory = await mkdtemp('pilot/.ballots-')
  try {
    await stage(directory, cases)
    await publish(directory)
  } finally {
    await rm(directory, { recursive: true })
  }
}

try {
  await build(comparisons(process.argv.slice(2)))
} catch (cause) {
  console.error(new Error(`pilot/ballots/render.mjs could not build the ballot set. ${cause.message}`, { cause }))
  process.exitCode = 1
}
