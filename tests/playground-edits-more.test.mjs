/** Edits that cross the boundary between the drawing, the source editor and a file on disk. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { text } from 'node:stream/consumers'
import { chromium } from 'playwright-core'
import { webServer } from '../scripts/web/server.mjs'

const server = webServer()
let browser, url
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  await new Promise((done) => server.close(done))
})

const fence = (view, ...lines) =>
  ['```mermaid', 'flowchart LR', ...lines, '%%@relay 1', '%%@view ' + view, '```', ''].join('\n')
const shop = fence('shop "Shop"', 'web[Website] --> api[Orders] --> db[Database]')
const system = shop + '\n' + fence('shop.api', 'cart[Cart] --> pay[Payments]')
const undo = process.platform === 'darwin' ? 'Meta+z' : 'Control+z'

async function open(t, source = shop, address = url) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(8000)
  await page.goto(address)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const ready = () => page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  const input = page.getByLabel('Diagram source')
  await ready()
  if (address === url) await input.fill(source)
  await button('Edit parts').click()
  const panel = page.getByRole('region', { name: 'Edit parts' })
  const part = panel.getByRole('combobox', { name: 'Part', exact: true })
  const name = panel.getByRole('textbox', { name: 'Name', exact: true })
  const rename = async (label) => {
    await name.fill(label)
    await button('Rename').click()
    await ready()
  }
  await part.waitFor()
  return { page, panel, input, button, ready, part, name, rename }
}

test('editing a view alone hides both the panel and its button until Cancel', async (t) => {
  const { panel, button, ready } = await open(t, system)
  await button('Edit this view').click()
  await ready()
  assert.equal(await panel.isVisible(), false)
  assert.equal(await button('Edit parts').isVisible(), false)
  await button('Cancel').click()
  await ready()
  await panel.waitFor()
})

test('the part list follows Explore and keeps the chosen part through a mode and theme change', async (t) => {
  const { page, button, ready, part, rename, input } = await open(t, system)
  await button('Explore Orders').first().click()
  await part.selectOption({ label: 'Payments' })
  await button('Dark mode').click()
  await ready()
  await button('Colors').click()
  await page.getByLabel('Theme', { exact: true }).selectOption({ label: 'Blueprint' })
  await ready()
  await rename('Billing')
  assert.equal(await input.inputValue(), system.replace('Payments', 'Billing'))
  await page.getByText(/shop.api ·/).waitFor()
})

test('a desktop edit restores the hidden source, focus and scroll, with one Undo', async (t) => {
  const { page, button, input, rename } = await open(t, shop + '\nMore text\n'.repeat(120))
  const canvas = page.locator('.pg-canvas')
  await button('Hide source').click()
  const top = await canvas.evaluate((el) => (el.scrollTop = 120))
  await rename('Storefront')
  assert.equal(await input.isVisible(), false)
  assert.ok(await button('Rename').evaluate((el) => el === document.activeElement))
  assert.equal(await canvas.evaluate((el) => el.scrollTop), top)
  await button('Show source').click()
  assert.match(await input.inputValue(), /web\[Storefront\]/)
  await input.press(undo)
  assert.equal(await input.inputValue(), shop + '\nMore text\n'.repeat(120))
})

test('an edit keeps the keystroke just before it and Undo leaves that keystroke in place', async (t) => {
  const { input, name, button, ready } = await open(t, '\n' + shop)
  await name.fill('Storefront')
  await input.evaluate((el) => el.setSelectionRange(0, 0))
  await input.press('x')
  await button('Rename').click()
  await ready()
  assert.equal(await input.inputValue(), 'x\n' + shop.replace('Website', 'Storefront'))
  await input.press(undo)
  assert.equal(await input.inputValue(), 'x\n' + shop)
})

test('moving parts of a bare graph gives a taken ID a free suffix', async (t) => {
  const source = 'flowchart LR\nweb[Website] --> orders[API] --> orders2[Database]'
  const { panel, button, input, ready } = await open(t, source)
  await panel.getByText('Move into its own diagram').click()
  await panel.getByLabel('Name of the new part').fill('Orders')
  await button('Move').click()
  await ready()
  assert.match(await input.inputValue(), /^```mermaid\n[\s\S]*%%@view system\.orders3\n/)
  await button('Explore Orders').first().waitFor()
  await input.press(undo)
  assert.equal(await input.inputValue(), source)
})

test('an empty selection leaves the diagram in place', async (t) => {
  const { panel, button, input } = await open(t)
  await panel.getByText('Move into its own diagram').click()
  await panel.getByRole('checkbox', { name: 'Website' }).uncheck()
  await panel.getByLabel('Name of the new part').fill('Store')
  await button('Move').click()
  await panel.getByText('Choose parts to move.').waitFor()
  assert.equal(await input.inputValue(), shop)
})

test('a blank name shows the problem and its repair without changing the source', async (t) => {
  const { panel, rename, input } = await open(t)
  await rename('   ')
  await panel.getByText('A part needs a name. Write a name in plain text.').waitFor()
  assert.equal(await input.inputValue(), shop)
})

test('parts can share a name and still be chosen separately', async (t) => {
  const { rename, part, input } = await open(t)
  await rename('Orders')
  assert.equal(await input.inputValue(), shop.replace('Website', 'Orders'))
  await part.selectOption({ index: 1 })
  await rename('Purchases')
  assert.equal(await input.inputValue(), shop.replace('Orders', 'Purchases').replace('Website', 'Orders'))
})

test('a quoted diagram refuses a new fence and explains where to put it', async (t) => {
  const source = shop.trimEnd().replace(/^/gm, '> ')
  const { panel, button, input } = await open(t, source)
  await button('Add').click()
  await panel.getByText(/This diagram can’t take a new fence here.*outside a quote or list/).waitFor()
  assert.equal(await input.inputValue(), source)
})

test('clicking a group title selects its name and ticks the group', async (t) => {
  const source = fence('shop "Shop"', 'subgraph store[Store]', 'web --> api', 'end', 'api --> db')
  const { page, panel, name } = await open(t, source)
  await page.locator('.pg-article [data-layout]:visible [data-group=store]').getByText('Store').click()
  assert.equal(await name.inputValue(), 'Store')
  await panel.getByText('Move into its own diagram').click()
  assert.ok(await panel.getByRole('checkbox', { name: 'Store' }).isChecked())
})

test('Undo and Redo work while the source is hidden', async (t) => {
  const { page, button, input, rename, ready } = await open(t)
  await button('Hide source').click()
  await rename('Storefront')
  await page.keyboard.press(undo)
  await ready()
  assert.equal(await input.inputValue(), shop)
  assert.equal(await input.isVisible(), false)
  await page.keyboard.press(undo.replace('+', '+Shift+'))
  await ready()
  assert.equal(await input.inputValue(), shop.replace('Website', 'Storefront'))
})

test('typing right after Add still opens the diagram it added', async (t) => {
  const { page, button, input, part } = await open(t)
  await part.selectOption({ label: 'Orders' })
  await button('Add').click()
  await input.press('ArrowRight')
  await input.press('x')
  await page.getByText(/shop.api ·/).waitFor()
  assert.equal(await part.evaluate((el) => el.selectedOptions[0].label), 'New partx')
})

test('a name of two lines keeps its line break', async (t) => {
  const source = shop.replace('Website', 'Web<br/>site')
  const { button, name, rename, input } = await open(t, source)
  assert.equal(await name.inputValue(), 'Web<br/>site')
  await button('Rename').click()
  assert.equal(await input.inputValue(), source)
  await rename('Web<br/>shop')
  assert.equal(await input.inputValue(), source.replace('[Web<br/>site]', '["Web<br/>shop"]'))
})

test('the ticked part follows the list until someone ticks one by hand', async (t) => {
  const { page, panel, name, part } = await open(t)
  const ticked = () => panel.getByRole('checkbox', { checked: true }).evaluateAll((all) => all.map((box) => box.value))
  await panel.getByText('Move into its own diagram').click()
  await part.selectOption({ label: 'Orders' })
  assert.deepEqual(await ticked(), ['api'])
  await panel.getByRole('checkbox', { name: 'Website' }).check()
  await page.locator('.pg-article [data-layout]:visible [data-node=db]').click()
  assert.equal(await name.inputValue(), 'Database')
  assert.deepEqual(await ticked(), ['web', 'api'])
})

test('a part chosen in the list is the one marked in the drawing', async (t) => {
  const { page, part } = await open(t)
  const node = (id) => page.locator(`.pg-article [data-layout]:visible [data-node=${id}]`)
  await node('web').click()
  await part.selectOption({ label: 'Database' })
  await page.locator('.pg-article [data-layout]:visible [data-node=db][data-selected]').waitFor()
  assert.equal(await node('web').getAttribute('data-selected'), null)
})

test('a look inside a part keeps the move someone began', async (t) => {
  const { panel, button } = await open(t, system)
  await panel.getByText('Move into its own diagram').click()
  await panel.getByRole('checkbox', { name: 'Database' }).check()
  await panel.getByLabel('Name of the new part').fill('Store')
  await button('Explore Orders').first().click()
  await panel.getByRole('combobox', { name: 'Part', exact: true }).locator('option', { hasText: 'Cart' }).waitFor({ state: 'attached' })
  await button('Back to Shop').click()
  await panel.getByRole('checkbox', { name: 'Database' }).waitFor()
  assert.ok(await panel.getByRole('checkbox', { name: 'Database' }).isChecked())
  assert.equal(await panel.getByLabel('Name of the new part').inputValue(), 'Store')
})

test('after a move the panel has the new part and says what became of the links', async (t) => {
  const { page, panel, button, name } = await open(t)
  await button('Hide source').click()
  await panel.getByText('Move into its own diagram').click()
  await panel.getByRole('checkbox', { name: 'Website' }).uncheck()
  await panel.getByRole('checkbox', { name: 'Database' }).check()
  await panel.getByLabel('Name of the new part').fill('Storage')
  await button('Move').click()
  await panel.getByText('Moved 1 part. 1 link to the rest now goes through the new part.').waitFor()
  assert.equal(await name.inputValue(), 'Storage')
  await page.locator('.pg-article [data-layout]:visible [data-node=storage][data-selected]').waitFor()
})

test('a part that has a diagram offers to open it', async (t) => {
  const { page, panel, part, button } = await open(t, system)
  await part.selectOption({ label: 'Orders' })
  assert.equal(await panel.getByRole('button', { name: 'Add', exact: true }).isVisible(), false)
  await button('Open its diagram').click()
  await page.getByText(/shop.api ·/).waitFor()
})

test('a refusal names the part and shows its line in a hidden source', async (t) => {
  const { panel, button, input } = await open(t, shop.replace('%%@relay', 'style web fill:#eee\n%%@relay'))
  await button('Hide source').click()
  await panel.getByText('Move into its own diagram').click()
  await panel.getByLabel('Name of the new part').fill('Front')
  await button('Move').click()
  await button('Show line 4').click()
  assert.ok(await input.isVisible())
  assert.equal(await input.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)), 'web')
})

test('with the source hidden, Undo in a field takes back its typing and not the diagram', async (t) => {
  const { button, input, name, rename } = await open(t)
  await button('Hide source').click()
  await rename('Storefront')
  await name.focus()
  await name.press('End')
  await name.press('s')
  await name.press(undo)
  assert.equal(await name.inputValue(), 'Storefront')
  assert.equal(await input.inputValue(), shop.replace('Website', 'Storefront'))
})

for (const timing of ['before', 'after']) {
  test(`Add keeps the new diagram selected when its label breaks ${timing} the first redraw and is repaired`, async (t) => {
    const { page, button, input, part } = await open(t)
    await part.selectOption({ label: 'Orders' })
    await button('Add').click()
    if (timing === 'after') await page.getByText(/shop.api ·/).waitFor()
    await input.press('Delete')
    await page.locator('.pg-foot [data-state=error]').waitFor({ state: 'attached' })
    await input.pressSequentially('Basket')
    await page.getByText(/shop.api ·/).waitFor()
  })
}

test('the arrow keys that follow a link choose its part in the panel', async (t) => {
  const { page, name } = await open(t)
  await page.locator('.pg-article [data-layout]:visible [data-node=web]').click()
  await page.keyboard.press('ArrowRight')
  assert.equal(await name.inputValue(), 'Orders')
})

test('parts can move into one whose name Mermaid would read as its own word', async (t) => {
  const { panel, button, input, ready } = await open(t)
  await panel.getByText('Move into its own diagram').click()
  await panel.getByLabel('Name of the new part').fill('End user')
  await button('Move').click()
  await ready()
  assert.match(await input.inputValue(), /%%@view shop\.part-end-user\n/)
})

async function preview(t, markdown) {
  const dir = await mkdtemp('.qa/preview-parts-')
  const path = dir + '/shop.md'
  t.after(() => rm(dir, { recursive: true, force: true }))
  await writeFile(path, markdown)
  const child = spawn(process.execPath, ['dist/cli/relay.js', 'preview', path, '--json', '--no-open'])
  const closed = once(child, 'close')
  t.after(async () => {
    if (child.exitCode === null) child.kill('SIGKILL')
    await closed
  })
  const errors = text(child.stderr)
  const [chunk] = await Promise.race([
    once(child.stdout, 'data'),
    closed.then(async () => { throw new Error(await errors) }),
  ])
  return { ...await open(t, markdown, JSON.parse(String(chunk)).url), path }
}

test('relay preview follows a disk change and saves the edited file with CRLF', async (t) => {
  const { page, path, button, part, input, ready } = await preview(t, shop)
  const disk = shop.replace('Website', 'Storefront').replaceAll('\n', '\r\n')
  await writeFile(path, disk)
  await part.selectOption({ label: 'Storefront' })
  await button('Add').click()
  await ready()
  assert.equal(await input.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)), 'New part')
  const saving = page.waitForRequest((request) => request.method() === 'PUT')
  await button('Save').click()
  await page.locator('button:disabled', { hasText: /^Save$/ }).waitFor()
  const added = ['', '```mermaid', 'flowchart LR', 'api', 'part[New part]', '%%@relay 1', '%%@view shop.web', '```', '']
  const edited = disk + added.join('\r\n')
  assert.equal((await saving).postDataJSON().markdown, edited)
  assert.equal(await readFile(path, 'utf8'), edited)
})
