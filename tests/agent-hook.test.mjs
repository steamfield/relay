import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { after, test } from 'node:test'

const hook = resolve(import.meta.dirname, '../.claude/hooks/tests-through-rr.mjs')
const home = mkdtempSync(join(tmpdir(), 'relay-hook-'))
after(() => rmSync(home, { recursive: true, force: true }))
mkdirSync(join(home, '.rr'))
writeFileSync(join(home, '.rr/config.yaml'), 'hosts:\n    prod:\n        ssh: [prod]\n')
// It fails when it's run, as rr does for an option it doesn't have.
writeFileSync(join(home, 'rr'), '#!/bin/sh\nexit 1\n')
chmodSync(join(home, 'rr'), 0o755)

const ask = (command, HOME = home) =>
  spawnSync(process.execPath, [hook], {
    input: JSON.stringify({ tool_input: { command } }),
    env: { HOME, PATH: home + delimiter + process.env.PATH },
    encoding: 'utf8',
  })

test('an agent is sent to rr when it starts tests on its own machine', () => {
  for (const command of [
    'node --test tests/a.test.mjs',
    'npm run build && node --test "tests/a.test.mjs" 2>&1 | tail -5',
    'cd apps/landing && CI=1 npx playwright test e2e/docs.spec.ts',
    'timeout 60 node --test --test-name-pattern x tests/a.test.mjs',
    'npm test',
    'npm run verify',
    'npm --prefix apps/landing run verify',
    'node_modules/.bin/vitest run',
  ]) {
    const { status, stderr } = ask(command)
    assert.equal(status, 2, command)
    assert.match(stderr, /rr t tests\/<file>\.test\.mjs/)
  }
})

test('an agent can still use rr, build, and write about tests', () => {
  for (const command of [
    'rr t tests/a.test.mjs',
    'rr verify && rr cli',
    'rr run "node --test tests/a.test.mjs"',
    'npm run build && npm run check',
    'npm install --save-dev vitest',
    'grep -n "npm test" README.md',
    'git commit -m "Run node --test; npm test"',
    "cat > a.md <<'E'\nnpm test\nE",
    'node_modules/.bin/playwright-core install chromium',
    'RELAY_LOCAL=1 node --test tests/a.test.mjs',
  ])
    assert.equal(ask(command).status, 0, command)
})

test('tests run locally where rr has no such host', () => {
  assert.equal(ask('npm test', join(home, 'nobody')).status, 0)
})
