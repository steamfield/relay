/** Read the two existing Astro builds without a network connection or dev server. */
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const references = {
  rr: {
    repo: 'rr',
    revision: '3e91603',
    selector: 'svg[role=img]:visible:has([data-host])',
    still: 9000,
    sources: ['components/landing/FlowDiagram.tsx', 'lib/flow.ts'],
  },
  foreman: {
    repo: 'claude-codex',
    revision: '3a0f6ed',
    selector: '[data-session-diagram] .session-canvas',
    still: 19500,
    sources: [
      'components/landing/SessionDiagram.tsx',
      'components/landing/session/SessionCanvas.tsx',
      'data/session.ts',
    ],
  },
}

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Inspect the source revision and the exact bytes a participant sees in the local build. */
export function reference(name) {
  const { repo, revision, selector, still, sources } = references[name]
  const site = join(homedir(), 'Projects', repo, 'site')
  const git = (...args) => execFileSync('git', ['-C', site, ...args], { encoding: 'utf8' }).trim()
  const commit = git('rev-parse', 'HEAD')
  assert.ok(commit.startsWith(revision), 'Reference changed since the planning comparison')
  assert.equal(git('status', '--porcelain', '--', 'src'), '', 'Reference source has local edits')
  const sourceHashes = Object.fromEntries(sources.map((s) => [s, digest(readFileSync(join(site, 'src', s)))]))
  return { site, selector, provenance: { repo, commit, still, sourceHashes, served: {} } }
}

/** Only supply files from the selected static site to Chromium. */
export async function landing(page, ref) {
  const root = join(ref.site, 'dist')
  const origin = 'http://127.0.0.1:49816'
  await page.route('**/*', async (route) => {
    const { origin: target, pathname } = new URL(route.request().url())
    const path = pathname === '/' ? '/index.html' : pathname
    const file = resolve(root, '.' + path)
    if (target !== origin || !file.startsWith(root + sep) || !existsSync(file)) return route.abort()
    ref.provenance.served[path] = digest(readFileSync(file))
    return route.fulfill({ path: file })
  })
  await page.goto(origin)
  const drawing = page.locator(ref.selector)
  await drawing.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  return drawing
}
