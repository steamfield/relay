import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { webServer } from '../scripts/web/server.mjs'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { maxBytes, matchesEdit, openDocument, openFile } from '../apps/web/read/files.mjs'

const fixture = await readFile('Examples/relay-walkthrough.md', 'utf8')
const source = fixture.replaceAll('\n', '\r\n')
const revised = source.replace('[Mailer]', '[Courier]')
const upload = (text, name = 'sample.md') => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) })

test('Read rejects unreadable files before decoding and preserves bytes on valid UTF-8', async () => {
  const error = async (file) => (await openFile(file)).error
  assert.equal(await error(null), 'Select one local Markdown file.')
  assert.equal(
    await error(new File([], 'empty.md')),
    'This file is empty. Choose a Markdown document with some text.',
  )
  assert.equal(
    await error(new File(['a'.repeat(maxBytes + 1)], 'long.md')),
    'This file exceeds 2 MiB. Choose a smaller document.',
  )
  assert.equal(
    await error(new File([new Uint8Array([0xff])], 'bad.md')),
    'The file is not UTF-8 text. Save it as UTF-8 and try again.',
  )
  assert.equal(
    await error(new File(['hello\0'], 'bad.md')),
    'This file contains binary data. Choose a UTF-8 Markdown file.',
  )
  const markdown = '\uFEFF' + source
  assert.deepEqual(await openFile(new File([markdown], 'good.md')), { name: 'good.md', markdown })
})

test('the same revision and exact targeted body are both required when returning from Playground', async () => {
  const document = compileDocument(source).value
  const session = { documentId: 'a', document, ...(await openDocument({ markdown: source })) }
  const request = {
    documentId: 'a',
    source,
    blockIndex: 1,
    revision: document.revision,
    range: document.blocks[1].range,
  }
  const proposed = { documentId: 'a', revision: document.revision, blockIndex: 1, markdown: revised }
  assert.equal(matchesEdit(session, request, proposed), true)
  for (const changed of [
    { documentId: 'other' },
    { blockIndex: 2 },
    { revision: 'old' },
    { markdown: undefined },
    { markdown: revised.replace('checkout[Checkout]', 'checkout[Wrong]') },
    { markdown: revised.replace('The article ends here.', 'Tampered') },
    { markdown: revised.replaceAll('\r\n', '\n') },
  ])
    assert.equal(matchesEdit(session, request, { ...proposed, ...changed }), false, JSON.stringify(changed))
})

async function setup(t, width = 1120, start = 'read', hold) {
  const server = webServer()
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(() => server.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width, height: 800 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  t.after(() => assert.deepEqual(errors, []))
  page.setDefaultTimeout(10000)
  const url = 'http://127.0.0.1:' + server.address().port + '/relay/#' + start
  if (hold) {
    await page.route('**/markdown-*.js', async (route) => {
      await hold.promise
      await route.continue()
    })
    await Promise.all([page.waitForRequest('**/markdown-*.js'), page.goto(url)])
    return page
  }
  await page.goto(url)
  if (start === 'read') await page.locator('#article .read-source').first().waitFor()
  else await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  return page
}

test('open, edit and download exactly the second fence, restore focus and protect unsaved revisions', async (t) => {
  const page = await setup(t)
  await page.locator('#file').setInputFiles(upload(source))
  await page.getByText('sample.md', { exact: true }).waitFor()
  assert.deepEqual(await page.locator('#article .read-source summary').allTextContents(), [
    'Source · Lines 5–9',
    'Source · Lines 15–33',
    'Source · Lines 41–48',
    'Source · Lines 58–64',
  ])
  const second = page.locator('#article .read-source').nth(1)
  await second.locator('summary').click()
  assert.match(await second.locator('pre').innerText(), /worker\[Mailer\]/)
  await second.locator('button').click()
  const editor = page.getByLabel('Diagram source')
  await editor.fill((await editor.inputValue()).replace('[Mailer]', '[Courier]'))
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.getByText('sample.md · Edited', { exact: true }).waitFor()
  assert.equal(await second.locator('button').evaluate((el) => el.matches(':focus')), true)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download revised Markdown' }).click()
  const file = await download
  assert.equal(file.suggestedFilename(), 'sample.revised.md')
  assert.equal(await readFile(await file.path(), 'utf8'), revised)
  page.once('dialog', (d) => d.dismiss())
  await page.locator('#examples').selectOption('shop')
  assert.equal(await page.locator('#filename').innerText(), 'sample.md · Edited')
})

const editSecondDiagram = async (page) => {
  await page.locator('#file').setInputFiles(upload(source))
  await page.getByText('sample.md', { exact: true }).waitFor()
  await page.locator('#article .read-source button').nth(1).click()
  const editor = page.getByLabel('Diagram source')
  await editor.fill((await editor.inputValue()).replace('[Mailer]', '[Courier]'))
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.getByText('sample.md · Edited', { exact: true }).waitFor()
}

test('Read says a download was requested until another document opens', async (t) => {
  const page = await setup(t)
  await editSecondDiagram(page)
  const status = page.locator('.read-tools').getByRole('status')
  assert.equal(await status.innerText(), '')
  await page.getByRole('button', { name: 'Download revised Markdown' }).click()
  await page.getByText('Download requested · sample.revised.md', { exact: true }).waitFor()
  assert.equal(await status.innerText(), 'Download requested · sample.revised.md')
  page.once('dialog', (d) => d.accept())
  await page.locator('#file').setInputFiles(upload('# Next', 'next.md'))
  await page.getByText('next.md', { exact: true }).waitFor()
  assert.equal(await status.innerText(), '')
})

test('Read says when the browser refuses a download, and the next try works', async (t) => {
  const page = await setup(t)
  await editSecondDiagram(page)
  await page.evaluate(() => {
    const create = URL.createObjectURL
    URL.createObjectURL = () => {
      URL.createObjectURL = create
      throw new Error('Refused')
    }
  })
  const status = page.locator('.read-tools').getByRole('status')
  const button = page.getByRole('button', { name: 'Download revised Markdown' })
  await button.click()
  await page.getByText(/^Download failed/).waitFor()
  assert.equal(
    await status.innerText(),
    'Download failed. Check browser permissions and try the download again.',
  )
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()])
  assert.equal(await readFile(await file.path(), 'utf8'), revised)
  assert.equal(await status.innerText(), 'Download requested · sample.revised.md')
})

test('phone Read protects a live article from failed opens and keeps imported prose local', async (t) => {
  const page = await setup(t, 360)
  const urls = []
  page.on('request', (r) => urls.push(r.url()))
  await page.locator('#file').setInputFiles(upload([0xff]))
  await page.getByText(/The file is not UTF-8 text/).waitFor()
  assert.equal(await page.locator('#article h1').first().innerText(), 'How a receipt reaches the customer')
  await page.getByRole('button', { name: 'Paste Markdown' }).click()
  await page
    .getByLabel('Markdown document')
    .fill('# Local-only-571\n\n![cat](https://example.org/cat.png)\n\n<script>alert(1)</script>')
  await page.getByRole('button', { name: 'Read document' }).click()
  await page.getByText('Local-only-571', { exact: true }).first().waitFor({ state: 'attached' })
  await page
    .getByText(/No Relay diagrams found/)
    .first()
    .waitFor()
  assert.equal(await page.locator('#article h1').innerText(), 'Local-only-571')
  assert.equal(await page.locator('#article img,#article script').count(), 0)
  assert.deepEqual(
    await page.evaluate(() => [
      document.documentElement.scrollWidth,
      localStorage.length,
      sessionStorage.length,
    ]),
    [360, 0, 0],
  )
  assert.ok(urls.every((url) => url.startsWith('http://127.0.0.1:') && !url.includes('Local-only-571')))
  assert.ok(page.url().endsWith('/relay/#read'))
})

test('dropped document supersedes a pending file and an invalid story shows a copyable source line', async (t) => {
  const page = await setup(t)
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = function () {
      if (this.name !== 'slow.md') return read.call(this)
      return new Promise((resolve) => {
        window.resumeFile = () => resolve(read.call(this))
      })
    }
  })
  await page.locator('#file').setInputFiles(upload('# Old article', 'slow.md'))
  await page.waitForFunction(() => !!window.resumeFile)
  await page.evaluate(
    (text) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([text], 'delivery.md', { type: 'text/markdown' }))
      window.dispatchEvent(new DragEvent('drop', { dataTransfer }))
    },
    fixture.replace('%%@send worker -> provider "Busy"', '%%@send worker -> missing "Busy"'),
  )
  await page.getByText('delivery.md', { exact: true }).waitFor()
  await page.evaluate(() => window.resumeFile())
  // The name appears when compiling starts. The notice clears when it ends.
  await page.locator('#notice').waitFor({ state: 'hidden' })
  assert.match(
    await page.locator('#issues').innerText(),
    /Line 26, column 21 · Unknown node missing[\s\S]*%%@send worker -> missing "Busy"/,
  )
  assert.equal(await page.locator('#article h1').innerText(), 'How a receipt reaches the customer')
  assert.deepEqual(await page.locator('#article .read-source summary').allTextContents(), [
    'Source · Lines 5–9',
    'Source · Lines 41–48',
    'Source · Lines 58–64',
  ])
  assert.equal(await page.locator('#article p').last().innerText(), 'The article ends here.')
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.locator('#issues button').filter({ hasText: 'Copy explanation' }).first().click()
  const manual = page.locator('#issues textarea')
  assert.match(await manual.inputValue(), /Line 26, column 21 · Unknown node missing/)
})

test('a valid document gets no card about the shape of its drawings', async (t) => {
  const page = await setup(t)
  const chain = Array.from({ length: 9 }, (_, i) => `p${i}[Service number ${i}]`).join(' --> ')
  const markdown = `# Long\n\n\`\`\`mermaid\nflowchart LR\n${chain}\n%%@relay 1\n\`\`\`\n`
  assert.equal((await prepareDocument(markdown)).value.report.diagnostics[0].code, 'W_FOLD')
  await page.locator('#file').setInputFiles(upload(markdown, 'long.md'))
  await page.getByText('long.md', { exact: true }).waitFor()
  await page.locator('#article figure').waitFor()
  assert.equal(await page.locator('#issues').innerText(), '')
})

test('nested source inspection follows the visible view and cancel restores the same keyboard anchor', async (t) => {
  const page = await setup(t)
  await page.locator('#examples').selectOption('shop')
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).click()
  await page.getByText('Source · Lines 32–42', { exact: true }).waitFor()
  await page.locator('#article .read-source summary').click()
  assert.match(await page.locator('#article .read-source pre').innerText(), /%%@view shop.payments\n/)
  await page.locator('#article .read-source button').click()
  assert.match(await page.getByLabel('Diagram source').inputValue(), /%%@view shop.payments\n/)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.deepEqual(
    await page.evaluate(() => [
      location.hash,
      document.activeElement.textContent,
      document.querySelector('#article .relay-crumbs strong').textContent,
    ]),
    ['#read', 'Edit diagram', 'Payments'],
  )
})

const dropFile = (page, bytes, name) =>
  page.evaluate(
    ([data, filename]) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([new Uint8Array(data)], filename, { type: 'text/markdown' }))
      window.dispatchEvent(new DragEvent('drop', { dataTransfer }))
    },
    [[...Buffer.from(bytes)], name],
  )

for (const method of ['picker', 'drop'])
  test('an edit typed while a ' + method + ' file is still opening is kept and can be applied', async (t) => {
    const page = await setup(t)
    const dialogs = []
    page.on('dialog', (d) => {
      dialogs.push(d.message())
      void d.accept()
    })
    await page.evaluate(() => {
      const read = File.prototype.arrayBuffer
      File.prototype.arrayBuffer = function () {
        return new Promise((resolve) => {
          window.resumeFile = () => resolve(read.call(this))
        })
      }
    })
    await page.locator('#article .read-source button').nth(1).click()
    if (method === 'picker') await page.locator('#file').setInputFiles(upload('# Replacement', 'large.md'))
    else await dropFile(page, '# Replacement', 'large.md')
    await page.waitForFunction(() => !!window.resumeFile)
    const editor = page.getByLabel('Diagram source')
    await editor.fill((await editor.inputValue()).replace('[Mailer]', '[Courier]'))
    await page.evaluate(() => window.resumeFile())
    await page.getByText(/Stopped opening the other document/).waitFor()
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await page.getByText('Receipt delivery.md · Edited', { exact: true }).waitFor()
    assert.match(await page.locator('#article .read-source pre').nth(1).textContent(), /worker\[Courier\]/)
    assert.equal(await page.getByText('Replacement', { exact: true }).count(), 0)
    assert.deepEqual(dialogs, [])
  })

test('a failed drop explains itself where the reader has scrolled and keeps the article', async (t) => {
  const page = await setup(t, 360)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.evaluate(() => window.scrollTo(0, 900))
  await dropFile(page, Buffer.from([0xff]), 'bad.md')
  const alert = page.getByText(/The file is not UTF-8 text/)
  await alert.waitFor()
  const { top, bottom, hit } = await alert.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const point = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return { top: box.top, bottom: box.bottom, hit: el.contains(point) }
  })
  assert.ok(top >= 0 && bottom <= 640 && hit, JSON.stringify({ top, bottom, hit }))
  assert.equal(await page.locator('#article h1').innerText(), 'How a receipt reaches the customer')
})

test('a long document appears with its first diagram and a later failed open leaves it loading', async (t) => {
  const page = await setup(t)
  const count = 40
  const long = '# Long\n\n' + ('~~~mermaid\nflowchart LR\n a[Alpha] --> b[Beta]\n~~~\n\n').repeat(count)
  await page.evaluate(() => {
    window.partial = null
    document.getElementById('article').addEventListener('relay-progress', () => {
      const pending = document.querySelectorAll('#article [data-relay-pending]').length
      window.partial ??= { pending, title: document.querySelector('#article h1').textContent }
    })
  })
  await page.locator('#file').setInputFiles(upload(long, 'long.md'))
  await page.waitForFunction(() => !!window.partial)
  const partial = await page.evaluate(() => window.partial)
  assert.equal(partial.title, 'Long')
  assert.ok(partial.pending > count / 2, partial.pending + ' still loading')
  await dropFile(page, Buffer.from([0xff]), 'bad.md')
  await page.getByText(/The file is not UTF-8 text/).waitFor()
  await page.waitForFunction((n) => document.querySelectorAll('#article .read-source').length === n, count)
  assert.equal(await page.locator('#article [data-relay-pending]').count(), 0)
  assert.equal(await page.locator('#filename').innerText(), 'long.md')
  assert.ok(await page.getByText(/The file is not UTF-8 text/).isVisible())
})

const failAfterFirst = (page) =>
  page.evaluate(() => {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (...args) {
      window.latest = this
      return post.apply(this, args)
    }
    document.getElementById('article').addEventListener('relay-progress', () => {
      window.failed ??= latest.dispatchEvent(new ErrorEvent('error'))
    })
  })
const broken = '# Broken\n\n' + ('~~~mermaid\nflowchart LR\n a --> b\n~~~\n\n').repeat(20)

test('a document that fails after its first diagram returns the previous article', async (t) => {
  const page = await setup(t)
  await failAfterFirst(page)
  await page.locator('#file').setInputFiles(upload(broken, 'broken.md'))
  await page.getByText(/Local diagram rendering failed/).waitFor()
  assert.equal(await page.locator('#article h1').innerText(), 'How a receipt reaches the customer')
  assert.equal(await page.locator('#filename').innerText(), 'Receipt delivery.md')
  assert.equal(await page.locator('#article .read-source').count(), 4)
})

test('a first document that fails leaves neither an article nor its filename', async (t) => {
  const page = await setup(t, 1120, 'playground')
  await failAfterFirst(page)
  await dropFile(page, broken, 'broken.md')
  await page.getByText(/Local diagram rendering failed/).waitFor()
  assert.equal(await page.locator('#article').innerText(), '')
  assert.equal(await page.locator('#filename').textContent(), '')
})

test('a visible error leaves nested navigation reachable on phone and desktop', async (t) => {
  for (const width of [360, 1120]) {
    const page = await setup(t, width)
    await page.setViewportSize({ width, height: 640 })
    await page.locator('#examples').selectOption('shop')
    await page.getByText('Shop.md', { exact: true }).waitFor()
    await page.waitForFunction(() => document.querySelectorAll('#article .read-source').length === 1)
    const enter = page.getByRole('button', { name: 'Explore Payments', exact: true }).first()
    await enter.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await dropFile(page, Buffer.from([0xff]), 'bad.md')
    await page.getByText(/The file is not UTF-8 text/).waitFor()
    await enter.evaluate((el) => el.click())
    const reachable = await page.locator('.relay-path > button:visible').evaluateAll((buttons) =>
      buttons.map((el) => {
        const box = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }),
    )
    assert.deepEqual(reachable, [true, true], width + ' px')
    assert.ok(await page.getByText(/The file is not UTF-8 text/).isVisible())
  }
})

test('opening another document during the first compiler load skips the earlier article', async (t) => {
  const hold = Promise.withResolvers()
  const page = await setup(t, 1120, 'read', hold)
  const workers = []
  page.on('worker', (worker) => workers.push(new URL(worker.url()).pathname))
  await page.locator('#examples').selectOption('shop')
  await page.locator('#theme').click()
  hold.resolve()
  await page.getByText('Shop.md', { exact: true }).waitFor()
  await page.locator('#notice').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#article figure').first().getAttribute('data-theme'), 'dark')
  assert.deepEqual(workers, ['/relay/worker.js'])
})
