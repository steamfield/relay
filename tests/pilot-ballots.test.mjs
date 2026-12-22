/** Checks the render command, study pages and printed rankings against the private key. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { pilotServer } from '../scripts/pilot/server.mjs'
import { ballots, comparisons, plainGraph } from '../pilot/ballots/plan.mjs'

const key = JSON.parse(await readFile('pilot/moderator/ballots.json', 'utf8'))
const tools = ['beautiful-mermaid', 'mermaid', 'relay']
// Rendering needs the comparison tools, which npm ci does not install.
const skip = !existsSync('pilot/tools/node_modules') && 'run npm run pilot:tools first'
const sample = ['--only', 'checkout.360']
const server = pilotServer()
let browser

before(async () => {
  browser = await chromium.launch()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
})

after(async () => {
  await browser.close()
  server.close()
})

async function openBallot(t, query) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 } })
  t.after(() => page.close())
  await page.goto(`http://127.0.0.1:${server.address().port}/ballots/index.html?${query}`)
  return page
}

async function workspace(t) {
  await mkdir('.qa', { recursive: true })
  const cwd = await mkdtemp('.qa/ballot-')
  t.after(() => rm(cwd, { recursive: true }))
  await mkdir(`${cwd}/pilot/ballots`, { recursive: true })
  await symlink(resolve('pilot/tools'), `${cwd}/pilot/tools`)
  await symlink(resolve('dist'), `${cwd}/dist`)
  return cwd
}

function render(cwd, args) {
  return spawnSync(process.execPath, [resolve('pilot/ballots/render.mjs'), ...args], { cwd, encoding: 'utf8' })
}

test('each canonical graph loses only its story lines at both widths', async () => {
  const product = await readFile('Product.md', 'utf8')
  const scenarios = await readFile('Scenarios.md', 'utf8')
  const checkout = product.split('```mermaid\n')[1].split('```')[0].trim()
  const rr = scenarios.split('```mermaid\n')[1].split('%%@')[0].trim()
  const billing = scenarios.split('```mermaid\n')[3].split('%%@')[0].trim()
  const graphs = comparisons([]).map(({ file, heading, width, graph }) =>
    [graph, width, plainGraph(file === 'Product.md' ? product : scenarios, heading)])
  assert.deepEqual(graphs, [
    ['checkout', 360, checkout], ['checkout', 1120, checkout],
    ['rr', 360, rr], ['rr', 1120, rr],
    ['billing', 360, billing], ['billing', 1120, billing],
  ])
})

test('only opaque PNG names reach authors and the key covers each renderer', { skip }, async t => {
  const cwd = await workspace(t)
  await symlink(resolve('Product.md'), `${cwd}/Product.md`)
  const run = render(cwd, sample)
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stdout + run.stderr, '')
  const generated = JSON.parse(await readFile(`${cwd}/pilot/moderator/ballots.json`, 'utf8'))
  const names = await readdir(`${cwd}/pilot/ballots/images`)
  assert.deepEqual(names.sort(), Object.keys(generated).map(id => id + '.png').sort())
  for (const name of names) assert.match(name, /^[0-9a-f]{16}\.png$/)
  assert.deepEqual(Object.values(generated).map(row => row.renderer).sort(), tools)
  for (const [id, row] of Object.entries(generated)) {
    assert.deepEqual(row, { graph: 'checkout', width: 360, renderer: row.renderer })
    assert.deepEqual(key[id], row)
    const png = await readFile(`${cwd}/pilot/ballots/images/${id}.png`)
    assert.equal(png.readUInt32BE(16), 656, row.renderer)
  }
})

test('the committed key covers every comparison in every tool', () => {
  assert.deepEqual(
    Object.values(key).map(({ graph, width, renderer }) => [graph, width, renderer].join()).sort(),
    comparisons([]).flatMap(({ graph, width }) => tools.map(tool => [graph, width, tool].join())).sort(),
  )
})

test('rendering one comparison again keeps the other five', { skip }, async t => {
  const cwd = await workspace(t)
  await symlink(resolve('Product.md'), `${cwd}/Product.md`)
  await cp('pilot/ballots/images', `${cwd}/pilot/ballots/images`, { recursive: true })
  await cp('pilot/ballots/orders.js', `${cwd}/pilot/ballots/orders.js`)
  await cp('pilot/moderator', `${cwd}/pilot/moderator`, { recursive: true })
  const run = render(cwd, sample)
  assert.equal(run.status, 0, run.stderr)
  assert.deepEqual(JSON.parse(await readFile(`${cwd}/pilot/moderator/ballots.json`, 'utf8')), key)
  assert.equal(await readFile(`${cwd}/pilot/ballots/orders.js`, 'utf8'), await readFile('pilot/ballots/orders.js', 'utf8'))
  assert.deepEqual((await readdir(`${cwd}/pilot/ballots/images`)).sort(), Object.keys(key).map(id => id + '.png').sort())
})

test('all tools share the same 2x article width and load at page size', async t => {
  const page = await openBallot(t, 'ballot=1')
  const images = await page.getByRole('img').evaluateAll(nodes => nodes.map(img =>
    [img.getAttribute('src'), img.naturalWidth, img.width, img.naturalHeight > 0]))
  assert.deepEqual(images.sort(), Object.entries(key).map(([id, { width }]) =>
    [`images/${id}.png`, (width - 32) * 2, width - 32, true]).sort())
  assert.deepEqual(await readdir('pilot/ballots/images').then(files => files.sort()),
    Object.keys(key).map(id => id + '.png').sort())
  assert.doesNotMatch(await page.content(), /mermaid|relay|cinegram/i)
})

test('five fixed ballots balance positions for every comparison', async t => {
  const positions = new Map()
  for (let number = 1; number <= 5; number++) {
    const page = await openBallot(t, 'ballot=' + number)
    const drawings = () => page.getByRole('img').evaluateAll(nodes => nodes.map(img => img.getAttribute('src')))
    const paths = await drawings()
    assert.equal(paths.length, 3 * comparisons([]).length)
    await page.reload()
    assert.deepEqual(await drawings(), paths)
    assert.deepEqual(paths.slice().sort(), Object.keys(key).map(id => `images/${id}.png`).sort())
    for (let start = 0; start < paths.length; start += 3) {
      const rows = paths.slice(start, start + 3).map(path => key[path.slice(7, -4)])
      const { graph, width } = rows[0]
      assert.deepEqual(rows.map(row => row.renderer).sort(), tools)
      assert.ok(rows.every(row => row.graph === graph && row.width === width))
      const group = graph + width
      if (!positions.has(group)) positions.set(group, [])
      positions.get(group).push(rows.map(row => row.renderer))
    }
  }
  for (const orders of positions.values()) {
    assert.equal(new Set(orders.map(order => order.join())).size, 5)
    for (const index of [0, 1, 2]) {
      const column = orders.map(order => order[index])
      assert.deepEqual(tools.map(tool => column.filter(value => value === tool).length).sort(), [1, 2, 2])
    }
  }
})

test('the full schedule rotates every author through all six permutations', () => {
  const groups = comparisons([]).map(group => ({ ...group, ids: ['a', 'b', 'c'] }))
  const schedule = ballots(groups)
  assert.equal(new Set(schedule.map(ballot => ballot[0].ids.join(''))).size, 5)
  for (const ballot of schedule) {
    assert.deepEqual(ballot.map(group => group.ids.join('')).sort(), ['abc', 'acb', 'bac', 'bca', 'cab', 'cba'])
  }
})

test('screen and print ask for all three ranks, ties and reasons in the same order', async t => {
  const page = await openBallot(t, 'ballot=4')
  const screen = await page.getByRole('main').innerText()
  assert.match(screen, /Ballot 4[\s\S]*checkout · 360 px[\s\S]*publish each drawing unchanged[\s\S]*Ties are allowed.[\s\S]*A ____   B ____   C ____\nWhy did you rank them this way\?/)
  const visibleImages = () => page.getByRole('img').evaluateAll(nodes =>
    nodes.filter(img => img.checkVisibility()).map(img => img.src))
  const images = await visibleImages()
  assert.ok(images.length > 0)
  await page.emulateMedia({ media: 'print' })
  assert.equal(await page.getByRole('main').innerText(), screen)
  assert.deepEqual(await visibleImages(), images)
  assert.match((await page.pdf()).toString('ascii', 0, 5), /^%PDF-/)
})

test('unknown, absent and duplicate ballot numbers stop before any drawings', async t => {
  for (const query of ['ballot=6', '', 'ballot=1x', 'ballot=1&ballot=2']) {
    const page = await openBallot(t, query)
    assert.equal(await page.getByRole('main').innerText(), 'Unknown ballot. Ask the moderator for a ballot number from 1 to 5.')
    assert.deepEqual(await page.getByRole('img').all(), [])
  }
})

test('renderer failure identifies the graph and keeps the previous ballot intact', { skip }, async t => {
  const cwd = await workspace(t)
  await writeFile(`${cwd}/Product.md`, '# Product\n## First use\n\n```mermaid\ninvalid diagram\n```\n')
  await writeFile(`${cwd}/pilot/ballots/orders.js`, 'previous')
  const run = render(cwd, sample)
  assert.equal(run.status, 1)
  assert.equal(run.stdout, '')
  assert.match(run.stderr, /checkout\.360 ballot from Product\.md: mermaid failed to render .*\.png at 360px/)
  assert.deepEqual((await readdir(`${cwd}/pilot`)).sort(), ['ballots', 'tools'])
  assert.deepEqual(await readdir(`${cwd}/pilot/ballots`), ['orders.js'])
  assert.equal(await readFile(`${cwd}/pilot/ballots/orders.js`, 'utf8'), 'previous')
})

test('invalid render selections fail before creating output', { skip }, async t => {
  const cwd = await workspace(t)
  for (const args of [['--only'], ['--only', 'rr.720'], ['--all']]) {
    const run = render(cwd, args)
    assert.equal(run.status, 1)
    assert.equal(run.stdout, '')
    assert.match(run.stderr, /Expected --only <checkout\|rr\|billing>\.<360\|1120> or no arguments/)
  }
  assert.deepEqual(await readdir(`${cwd}/pilot/ballots`), [])
})
