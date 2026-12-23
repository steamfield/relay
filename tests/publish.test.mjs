import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { unified } from 'unified'
import { VFile } from 'vfile'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import stringify from 'rehype-stringify'
import { chromium } from 'playwright-core'
import { validateDocument } from 'relay-diagrams/validate'
import { prepareDocument, remarkRelay } from 'relay-diagrams/publish'
import { tokenAt, editToken, compileDocument } from 'relay-diagrams/markdown'
import { decodeIndex, decodeScene } from 'relay-diagrams/payload'
import { compile, renderSvg } from 'relay-diagrams'
import { value, document } from './fixtures.mjs'

const processor = (options) =>
  unified().use(remarkParse).use(remarkRelay, options).use(remarkRehype).use(stringify)
const shop = document('Examples/shop')
const mixed = document('Examples/relay-walkthrough')
const platform = document('Examples/platform')
const fence = (source) => '~~~mermaid\n' + source + '\n~~~'
const plain = fence('flowchart LR\na(Caller) -.-> b[(Store)]')
const marked = fence('flowchart LR\na(Caller) -.-> b[(Store)]\n%%@relay 1')
const invalid =
  '😀\r\n\r\n> - ~~~mermaid\r\n>   flowchart LR\r\n>   api --> jobs\r\n>   %%@relay 1\r\n>   %%@step write "Write"\r\n>   %%@state  jbos running\r\n>   ~~~\r\n'
const checkFailure = (result, code) => {
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].code, code)
  return result.diagnostics[0]
}

for (const host of ['remark', 'markdown-it']) {
  test(
    host + ' gives people and tools one stable location across quotes, lists, Unicode and CRLF',
    async () => {
      const opts = { host, instanceId: 'draft-7' }
      const report = value(validateDocument(invalid, opts))
      const revision = report.revision
      assert.deepEqual(report, {
        version: 1,
        valid: false,
        status: 'invalid',
        message: 'Review the marked errors before publishing.',
        document: 'draft-7',
        revision,
        diagnostics: [
          {
            code: 'E_REFERENCE',
            severity: 'error',
            stage: 'story',
            document: 'draft-7',
            revision,
            block: 1,
            actual: 'jbos',
            expected: ['api', 'jobs'],
            message: 'Unknown node jbos.',
            repair: 'Use one of: api, jobs.',
            line: 8,
            column: 15,
            range: { start: 115, end: 119, line: 8, column: 15, endColumn: 19 },
          },
        ],
      })
      assert.deepEqual(await prepareDocument(invalid, { ...opts, strict: true }), {
        ok: false,
        diagnostics: report.diagnostics,
      })
      assert.deepEqual(value(await prepareDocument(invalid, opts)), {
        roots: [],
        diagnostics: report.diagnostics,
        report,
        width: 1088,
      })
      const body = value(compileDocument(invalid, { host })).blocks[0].body
      const at = body.indexOf('jbos')
      const token = value(tokenAt(invalid, host, 0, at, at + 4))
      assert.deepEqual(token.range, report.diagnostics[0].range)
      checkFailure(editToken(invalid + 'New paragraph', token, 'jobs'), 'E_CONFLICT')
      const corrected = value(editToken(invalid, token, 'jobs'))
      assert.equal(corrected, invalid.replace('jbos', 'jobs'))
      const fixed = value(validateDocument(corrected, opts))
      assert.notEqual(fixed.revision, revision)
      assert.deepEqual([fixed.status, fixed.diagnostics], ['valid', []])
      const tabbed = '- ~~~mermaid\n\tflowchart LR\n\ta --> b\n\t%%@relay 1\n\t%%@kind b broken\n  ~~~'
      const item = value(validateDocument(tabbed, opts)).diagnostics[0]
      assert.deepEqual(
        [item.range.line, item.range.column, item.actual, item.expected],
        [5, 12, 'broken', ['service', 'client', 'worker', 'queue', 'host', 'gateway', 'external']],
      )
    },
  )

  test(host + ' identifies mismatched closers without borrowing prose or claiming literal examples', () => {
    for (const ending of ['>   ```', '>   ~~', '~~~', '']) {
      const body = invalid.replace('>   ~~~', ending)
      const issue = value(validateDocument(body, { host })).diagnostics[0]
      assert.deepEqual(
        [issue.stage, issue.expected, issue.range, issue.repair],
        [
          'markdown',
          ['~~~'],
          { start: 10, end: 13, line: 3, column: 5, endColumn: 8 },
          'Close the block with ~~~ on its own line, keeping the same quote or list indentation.',
        ],
      )
      if (ending.startsWith('>'))
        assert.equal(body.slice(issue.related.start, issue.related.end), ending.slice(4))
    }
    for (const source of [
      plain,
      '~~~~text\n' + marked + '\n~~~~',
      '<!--\n' + marked + '\n-->',
      marked.replace('mermaid', 'mermad'),
      marked.replace(/^/gm, '    '),
    ]) {
      const result = value(validateDocument(source, { host }))
      assert.deepEqual([result.status, result.diagnostics], ['none', []])
      assert.match(result.message, /No Relay diagrams found.*mermaid.*%%@relay 1/)
    }
  })
}

test('strict builds and remark reject orphan commands at the original file token', async () => {
  for (const plain of [true, false]) {
    for (const marker of ['', '%%@realy 1']) {
      const source = invalid.replace('%%@relay 1', marker)
      const file = new VFile({ path: 'draft.md', value: source })
      await assert.rejects(processor({ plain }).process(file), (error) => {
        assert.deepEqual(
          [error.ruleId, error.file, error.line, error.column, error.fatal],
          ['E_SYNTAX', 'draft.md', 7, 5, true],
        )
        assert.match(error.message, /Insert %%@relay 1/)
        return true
      })
      assert.deepEqual(file.data.relay, value(validateDocument(source, { plain })))
      assert.equal(String(file), source)
    }
  }
})

test('two broken views leave their independent siblings available for enhancement', async () => {
  const source = shop.replace('api[Charge API]', 'api[Charge API') + '\n\n' + invalid + '\n\n' + marked
  const result = value(await prepareDocument(source))
  assert.deepEqual(
    result.roots.map((r) => r.views.map((v) => v.scene.path)),
    [['shop', 'shop.orders'], ['diagram']],
  )
  assert.deepEqual(
    result.diagnostics.map((d) => [d.code, d.block]),
    [
      ['E_SYNTAX', 2],
      ['E_REFERENCE', 3],
      ['E_REFERENCE', 5],
    ],
  )
  assert.deepEqual(result.diagnostics[1].related, result.diagnostics[0].range)
  const index = value(decodeIndex(result.roots[0].html.match(/data-relay-index>([^<]+)/)[1]))
  assert.deepEqual(
    index.views.map((v) => v.title),
    ['Shop', 'Orders'],
  )
  assert.equal(index.views[0].nodes.find((n) => n.id === 'payments').inside, 0)
  assert.deepEqual(await prepareDocument(source, { strict: true }), {
    ok: false,
    diagnostics: result.diagnostics,
  })
})

test('plain selection, fallbacks, duplicate instances and host HTML policy survive actual remark publication', async () => {
  const unsupported = fence('flowchart LR\na --> b\nclassDef red fill:red')
  const article = [mixed, plain, unsupported, '<script>alert(1)</script>', mixed].join('\n\n')
  const standard = await processor().process(article)
  const opted = await processor({ plain: true }).process(article)
  for (const file of [standard, opted]) {
    const html = String(file)
    assert.match(html, /<p>The checkout page sends each order/)
    assert.match(html, /<code class="language-text">receipt.delivered/)
    assert.match(html, /<code class="language-mermaid">sequenceDiagram/)
    assert.match(html, /classDef red fill:red/)
    assert.doesNotMatch(html, /alert\(1\)/)
    assert.deepEqual(
      [...html.matchAll(/<figure [^>]* id="([^"]+)"/g)].map((m) => m[1]),
      value(await prepareDocument(article, { plain: file === opted })).roots.map((root) => root.id),
    )
  }
  assert.match(String(standard), /<code class="language-mermaid">flowchart LR\na\(Caller\)/)
  assert.doesNotMatch(String(opted), /<code class="language-mermaid">flowchart LR\na\(Caller\)/)
  assert.deepEqual(
    opted.messages.map((d) => [d.ruleId, d.fatal]),
    [['E_UNSUPPORTED', false]],
  )
  const dark = value(await prepareDocument(marked, { instanceId: 'second', theme: 'dark' })).roots[0]
  assert.match(dark.html, /id="second-[^"]+" data-theme="dark"/)
  assert.doesNotMatch(dark.html, /data-relay-scene/)
  assert.deepEqual(
    [dark.path, dark.views[0].scene.nodes.map((n) => n.shape), dark.views[0].scene.edges[0].style],
    ['diagram', ['round', 'cylinder'], 'dotted'],
  )
})

test('actual no-script article retains indexed figures, captions, matching SVG content and valid scene payloads', async (t) => {
  const source = shop + '\n\n' + platform + '\n\n' + shop
  const result = value(await prepareDocument(source, { instanceId: 'article', strict: true }))
  const article = String(await processor({ instanceId: 'article' }).process(source))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ javaScriptEnabled: false })
  await page.setContent(article)
  const output = await page.locator('section[data-relay-root]').evaluateAll((sections) =>
    sections.map((section) => ({
      id: section.dataset.relayRoot,
      views: [...section.querySelectorAll(':scope > figure')].map((fig) => ({
        id: fig.id,
        title: fig.querySelector('figcaption > strong')?.textContent,
        scene: fig.querySelector('[data-relay-scene]')?.textContent,
        captions: [...fig.querySelectorAll('ol > li > strong')].map((s) => s.textContent),
      })),
      index: section.querySelector(':scope > script[data-relay-index]').textContent,
    })),
  )
  assert.equal(new Set(output.map((item) => item.id)).size, 3)
  assert.deepEqual(
    output.map((r) => r.views.map((v) => v.title)),
    [
      ['Shop', 'Payments', 'Retries', 'Orders'],
      ['Shop platform', 'Orders', 'Payment client'],
      ['Shop', 'Payments', 'Retries', 'Orders'],
    ],
  )
  for (const [i, root] of output.entries()) {
    const index = value(decodeIndex(root.index))
    assert.equal(index.scope, root.id)
    assert.deepEqual(
      index.views.map((v) => v.figureId),
      root.views.map((v) => v.id),
    )
    for (const [j, v] of root.views.entries()) {
      const scene = result.roots[i].views[j].scene
      assert.deepEqual(
        v.captions,
        scene.transcript.map((entry) => entry.caption),
      )
      if (scene.story) assert.deepEqual(value(decodeScene(v.scene)), scene)
      else assert.equal(v.scene, undefined)
    }
  }
  const standalone = value(await compile(shop.match(/```mermaid\n([^]*?)```/)[1]))
  assert.equal(standalone.story.poster, result.roots[0].views[0].scene.story.poster)
  const svg = value(renderSvg(result.roots[0].views[0].scene))
  const direct = await page
    .locator('svg[data-layout=wide]')
    .first()
    .evaluate((el, raw) => {
      const expected = new DOMParser().parseFromString(raw, 'image/svg+xml')
      return [el, expected].map((node) => [...node.querySelectorAll('text')].map((t) => t.textContent))
    }, svg)
  assert.deepEqual(direct[0], direct[1])
})

test('cancellation rejects the entire obsolete revision before or during compilation', async () => {
  const controller = new AbortController()
  const pending = prepareDocument(platform, { signal: controller.signal })
  controller.abort()
  checkFailure(await pending, 'E_CANCELLED')
  checkFailure(await prepareDocument(shop, { signal: controller.signal }), 'E_CANCELLED')
})

test('malformed input, budget overruns, forged signals and option accessors are never executed', async () => {
  for (const source of [null, undefined, '', [], '\ud800']) checkFailure(validateDocument(source), 'E_INPUT')
  checkFailure(validateDocument(marked + '😀'.repeat(524288)), 'E_LIMIT')
  const issue = checkFailure(await prepareDocument(Array(51).fill(marked).join('\n\n')), 'E_LIMIT')
  assert.equal(issue.range.line, 301)
  let touched = false
  for (const opts of [
    null,
    [],
    { theme: 'violet' },
    { width: 479 },
    { width: 1089 },
    { width: '960' },
    { width: 640.5 },
    { host: 'x' },
    { bogus: true },
    { plain: 1 },
    { signal: Object.create(AbortSignal.prototype) },
    { strict: 'yes' },
    { instanceId: 'evil" onclick' },
    {
      get theme() {
        touched = true
        return 'dark'
      },
    },
  ])
    checkFailure(await prepareDocument(marked, opts), 'E_INPUT')
  assert.equal(touched, false)
})

test('a nested quoted diagram becomes a figure in place, before other Mermaid transforms', async () => {
  const result = await processor().process(invalid.replace('jbos', 'jobs'))
  assert.match(String(result), /<blockquote>\s*<ul>\s*<li>\s*<figure/)
  assert.doesNotMatch(String(result), /language-mermaid/)
  const before = unified()
    .use(remarkParse)
    .use(() => (tree) => {
      tree.children[0].lang = 'already-claimed'
    })
    .use(remarkRelay)
    .use(remarkRehype)
    .use(stringify)
  await assert.rejects(before.process(marked), /before other code transforms/)
})

test('a wide drawing is composed for the column it will sit in', async () => {
  const widths = async (options) =>
    value(await prepareDocument(shop, { strict: true, ...options })).roots[0].views.map(
      ({ scene }) => scene.layouts.wide.width,
    )
  const usual = await widths()
  assert.ok(usual.every((width) => width === 1088))
  assert.deepEqual(
    await widths({ width: 832 }),
    usual.map(() => 832),
  )
})

test('bad color settings point to the role without reading getters or printing long values', async () => {
  let reads = 0
  for (const light of [{ get store() { reads++ } }, { store: 'x'.repeat(10000) }]) {
    const issue = checkFailure(await prepareDocument(marked, { colors: { light } }), 'E_INPUT')
    assert.equal(issue.location, 'colors.light.store')
    assert.ok(issue.message.length < 200)
  }
  assert.equal(reads, 0)
  checkFailure(await prepareDocument(marked, { colors: new (class {})() }), 'E_INPUT')
})

test('an incomplete section palette is rejected at the missing token', async () => {
  const colors = { dark: { store: '#7a4a1a' } }
  const [root] = value(await prepareDocument(shop, { colors })).roots
  const index = JSON.parse(root.html.match(/data-relay-index>([^<]+)/)[1])
  delete index.palette.dark.store
  const issue = checkFailure(decodeIndex(JSON.stringify(index)), 'E_PAYLOAD')
  assert.equal(issue.location, '$.palette.dark.store')
})
