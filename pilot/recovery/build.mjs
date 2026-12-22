/** Checks the recovery stories against their facts and builds the participant pages. */
import { mkdir, mkdtempDisposable, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { accountOf } from './lib/account.mjs'
import { checkAgreement } from './lib/agreement.mjs'
import { assets, writeAssets } from './lib/assets.mjs'
import { drawCinegram, findCinegram } from './lib/cinegram.mjs'
import { openMermaid } from './lib/mermaid.mjs'
import { studyPage } from './lib/page.mjs'
import { drawRelay } from './lib/relay.mjs'
import { checkStudyRules } from './lib/rules.mjs'
import { checkText, parseText } from './lib/text.mjs'

const recovery = import.meta.dirname
/** Mermaid has no clock or states, so only its participants, links and transfer order are compared. */
const comparisons = {
  relay: { timed: true, toleranceMs: 0 },
  mermaid: { timed: false, toleranceMs: 0 },
  cinegram: { timed: true, toleranceMs: 50 },
}

async function readFacts(directory) {
  const files = (await readdir(directory)).filter((file) => file.endsWith('.json')).sort()
  if (!files.length) throw new Error(`No facts files in ${directory}.`)
  return Promise.all(
    files.map(async (file) => {
      try {
        return JSON.parse(await readFile(join(directory, file), 'utf8'))
      } catch (cause) {
        throw new Error(`Cannot read facts ${file}. ${cause.message}`, { cause })
      }
    }),
  )
}

async function drawStory(facts, directory, { mermaid, cinegram }) {
  const { story, title } = facts
  const source = (file) => readFile(join(directory, file), 'utf8')
  return {
    relay: await drawRelay({ story, title, source: await source('relay.md') }),
    mermaid: await mermaid.draw({ story, source: await source('mermaid.mmd') }),
    cinegram: await drawCinegram(cinegram, { story, file: join(directory, 'cinegram.dgm') }),
  }
}

async function buildStory({ facts, directory, output, tools }) {
  checkStudyRules(facts)
  const text = parseText(facts.story, await readFile(join(directory, 'text.md'), 'utf8'))
  checkText(facts, text)
  const drawings = await drawStory(facts, directory, tools)
  for (const [tool, { account }] of Object.entries(drawings))
    checkAgreement({ story: facts.story, tool, facts: accountOf(facts), account, ...comparisons[tool] })
  for (const [tool, { figure }] of Object.entries(drawings)) {
    const page = studyPage({ title: facts.title, figure, text, assets: assets[tool] })
    await writeFile(join(output, `${facts.pages[tool]}.html`), page, { flag: 'wx' })
  }
}

/**
 * Builds one page per story and tool, replacing `output` only when every story passes.
 *
 * @param stories - Directory with one source directory per story.
 * @param facts - Directory with one facts file per story.
 * @throws {Error} When a story breaks a study rule, its text omits a fact, a tool disagrees with the
 * facts or two pages share a name. The message names the story.
 */
export async function buildRecovery({ stories = recovery, facts = join(recovery, '../facts'), output = join(recovery, 'pages') } = {}) {
  const allFacts = await readFacts(facts)
  const cinegram = await findCinegram()
  const target = resolve(output)
  await mkdir(dirname(target), { recursive: true })
  await using staging = await mkdtempDisposable(join(dirname(target), `.${basename(target)}-`))
  const staged = join(staging.path, 'pages')
  await mkdir(staged)
  const mermaid = await openMermaid()
  try {
    for (const story of allFacts)
      await buildStory({ facts: story, directory: join(stories, story.story), output: staged, tools: { mermaid, cinegram } })
  } finally {
    await mermaid.close()
  }
  await writeAssets(cinegram, join(staged, 'assets'))
  await rm(target, { recursive: true, force: true })
  await rename(staged, target)
  return allFacts.flatMap(({ pages }) => Object.values(pages))
}

if (import.meta.main) {
  const pages = await buildRecovery()
  console.log(`${pages.length} recovery pages ready in pilot/recovery/pages`)
}
