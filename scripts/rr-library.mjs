/**
 * Node's CLI sorts by path. That starts most theme checks and the VS Code playback tests just
 * as a shard is finishing. Start the longest files first so shorter ones fill the other cores.
 */
import { globSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { basename } from 'node:path'
import { run } from 'node:test'
import { spec } from 'node:test/reporters'

const [index, total] = process.argv.slice(2).map(Number)

// With six shards, each gets two theme files and a long browser file in the first three slots.
const themes = new Set(['blocks', 'blueprint', 'press', 'transit', 'theme-checks'])
const browser = new Set([
  'apps-sequence', 'gantt-planned-page-regressions', 'gantt-reader', 'playground', 'reader', 'vscode-markdown',
])
function priority(file) {
  const name = basename(file, '.test.mjs')
  if (themes.has(name) || name.startsWith('theme-mixes-')) return 0
  if (browser.has(name)) return 1
  return name.startsWith('theme-combinations-') ? 2 : 3
}

// Start from the same complete list on macOS and Linux before Node takes every nth file.
const files = globSync('tests/*.test.mjs').sort()
files.sort((a, b) => priority(a) - priority(b))
const tests = run({ files, concurrency: availableParallelism(), shard: { index, total } })
tests.on('test:fail', () => { process.exitCode = 1 })
tests.pipe(new spec()).pipe(process.stdout)
