import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { prepareDocument } from 'relay-diagrams/publish'
import { document, value } from './fixtures.mjs'

test('a task in the author guide leads to the system that names it below the drawing', async () => {
  const guide = document('docs/author-guide')
  const { roots } = value(await prepareDocument(guide, { strict: true }))
  const plan = roots.find(({ views }) => views[0].scene.type === 'gantt')
  assert.ok(plan, 'the guide needs a Gantt chart')
  const [chart] = plan.views
  const task = chart.scene.plan.tasks.find((t) => t.changes?.parts.length && t.status !== 'done')
  assert.ok(task, 'an unfinished task names a part it changes')

  const system = roots.find(({ views }) => views.some(({ scene }) => scene.path === task.changes.view))
  assert.ok(system && system !== plan, 'the task leads to a separate system')
  const target = system.views.find(({ scene }) => scene.path === task.changes.view)
  const links = plan.html.match(/<a\b[^>]+>/g) ?? []
  assert.ok(links.some((a) => a.includes(`data-task="${task.id}"`) && a.includes(`href="#${target.id}"`)),
    'the task links to the system figure')

  const { label } = chart.scene.nodes.find(({ id }) => id === task.id)
  const lines = system.html.match(/<div class="relay-planned">.*?<\/div>/gs) ?? []
  assert.ok(lines.some((line) => line.includes(`data-task="${task.id}"`) && line.includes(label)),
    `the system names “${label}” under its drawing`)
})

test('all six public pages include Gantt charts among the types Relay draws today', () => {
  const pages = [
    'README', 'Product', 'docs/author-guide', 'docs/large-systems', 'docs/install', 'apps/vscode/README',
  ]
  const outdated = [
    /\bfive types\b/i,
    /\b(?:plans|next (?:up|is|are)|still to come)[, :]+Gantt\b/i,
    /\bdoesn['’]t draw yet\b[^.!?]*\bGantt\b/i,
    /\bGantt first\b|\bGantt charts, then charts\b/i,
    /\bGantt(?: charts?)? (?:comes next|(?:is|are) (?:next|coming|(?:still )?to come))\b/i,
    /\bGantt(?: charts?)? and [^.!?]* are next\b/i,
  ]
  const problems = []
  for (const page of pages) {
    const prose = document(page)
      .replace(/^```[^\n]*\n[\s\S]*?^```$|^#+ .*$/gm, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*`]/g, '')
      .replace(/\s+/g, ' ')
    if (!/\bGantt charts?\b/i.test(prose)) problems.push(page + ' omits Gantt charts')
    for (const pattern of outdated) {
      const match = prose.match(pattern)
      if (match) problems.push(page + ' still says “' + match[0] + '”')
    }
  }
  assert.deepEqual(problems, [])
})

test('diagrams reports both sizes of the 26-task plan and pictures every section on a phone', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'relay-plan-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const script = join(import.meta.dirname, '../scripts/author.mjs')
  const file = join(import.meta.dirname, '../Examples/plan-long.md')
  const args = [script, file, '--phone', '--out', folder]
  const stdout = execFileSync(process.execPath, args, { encoding: 'utf8' })
  assert.match(stdout, /^ +plan +26 tasks +[1-9]\d* x [1-9]\d* +phone +[1-9]\d* x 2868$/m)
  const height = readFileSync(join(folder, 'plan.png')).readUInt32BE(20)
  assert.ok(height >= 2868, `plan.png is only ${height} px tall`)
})
