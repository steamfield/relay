/**
 * Stops a coding agent from running tests on this machine when rr can run them on `prod`, and names the command to use.
 * Claude Code and Codex both run it before a shell command. Without rr or that host, everything is allowed.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const local = [
  /^node\s(?:.*\s)?--test(?:\s|$)/,
  /^npm\s(?:.*\s)?(?:test|t)(?::\S+)?(?:\s|$)/,
  /^npm\s(?:.*\s)?run\s+(?:.*\s)?verify(?:\s|$)/,
  /^(?:npx\s+(?:-\S+\s+)*)?(?:\S*\/)?(?:vitest|playwright\s+test)(?:\s|$)/,
]

const advice = `Run tests on \`prod\` through rr, and only the ones your change affects:
  rr t tests/<file>.test.mjs ...   library tests, after a build
  rr page e2e/<file>.spec.ts ...   the landing page's unit tests, then these browser specs
  rr verify | rr cli | rr landing  a full gate, once, when the work is finished
Put RELAY_LOCAL=1 in front of a command that has to run here.`

/** The commands of a shell line, without what is quoted, in a heredoc or set in front of them. */
function commandsOf(line) {
  return line
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, '$3')
    .replace(/'[^']*'|"(?:\\[\s\S]|[^"\\])*"/g, '""')
    .split(/&&|\|\||[;|&\n(){}]/)
    .map((command) => command.trim().replace(/^(?:(?!RELAY_LOCAL=1\s)\w+=\S*\s+|(?:time|exec|env)\s+|timeout\s+(?:-\S+\s+)*\S+\s+)+/, ''))
}

function hasHost() {
  try {
    execFileSync('rr', ['--version'], { stdio: 'ignore' })
    return /^\s+prod:/m.test(readFileSync(join(homedir(), '.rr/config.yaml'), 'utf8'))
  } catch {
    return false
  }
}

const line = JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? ''
const found = commandsOf(line).find((command) => local.some((pattern) => pattern.test(command)))
if (found && hasHost()) {
  console.error(`Not run: ${found}\n${advice}`)
  process.exitCode = 2
}
