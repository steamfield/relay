/** Git graphs an author could write that are hard to label, to arrange or to say in words. */
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile, prepare } from '@steamfield/relay'
import { parse } from '@steamfield/relay/source'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { parseMarked } from '../dist/picture/svg.js'
import { pictureWords } from '../dist/render/picture-text.js'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'
import { docsExamples } from './pictures-fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const graph = (...lines) => ['gitGraph', ...lines].join('\n')
const pictureOf = async (source) => value(await compile(source)).picture
const commitsOf = async (source) => (await pictureOf(source)).data.commits

async function problemOf(source) {
  const result = await compile(source)
  assert.equal(result.ok, false)
  const [{ code, message, range }] = result.diagnostics
  return { code, message, at: source.slice(range.start, range.end) }
}
const texts = ({ svg }) => parseMarked(svg, 0).children
  .filter(item => item.name === 'text').map(item => item.children.join(''))

describe('labels that Relay adds', () => {
  test('the fixture gives its data', async () => {
    const { data } = await pictureOf(typeExamples.gitGraph.source)
    const { picture } = typeExamples.gitGraph.view
    assert.deepEqual(data, picture.data)
  })

  test('two equal messages both stay, and unnamed commits stay unnamed', async () => {
    const source = graph('commit "Fix"', 'commit msg:"Fix"', 'commit', 'commit id:""')
    assert.deepEqual(await commitsOf(source), [
      { message: 'Fix', branch: 'main', tags: [] }, { message: 'Fix', branch: 'main', tags: [] },
      { branch: 'main', tags: [] }, { branch: 'main', tags: [] },
    ])
  })

  test('a copy finds the commit with the authored ID', async () => {
    const source = graph('commit msg:"a"', 'branch b', 'commit id:"1"', 'checkout main', 'cherry-pick id:"1"', 'commit')
    const { layouts, picture } = value(await compile(source))
    assert.equal(picture.data.commits[2].copies, '1')
    assert.deepEqual(texts(layouts.wide.picture), ['main', 'a', 'Copy of 1', 'b', '1'])
  })

  test('a merge and a copy never say what Mermaid makes up', async () => {
    const source = graph(
      'commit id:"A"', 'branch b', 'commit id:"M" msg:"Card form"', 'commit id:" "', 'checkout main', 'merge b',
      'branch c', 'commit id:"C"', 'cherry-pick id:" " tag:""', 'cherry-pick id:"M" tag:"Kept"',
    )
    const { data } = await pictureOf(source)
    assert.deepEqual(data.commits.slice(3), [
      { branch: 'main', tags: [], merges: 'b', parents: [0, 2] },
      { id: 'C', branch: 'c', tags: [] },
      { branch: 'c', tags: [], copies: 'Commit 3', parents: [4, 2] },
      { branch: 'c', tags: ['Kept'], copies: 'M', parents: [5, 1] },
    ])
  })

  const quotes = [
    ['one kind of quotes', `'Say "hi"'`, 'Say "hi"'],
    ['both kinds', String.raw`"It's \"done\""`, `It's "done"`],
    ['a backslash at the end', String.raw`"C:\\"`, String.raw`C:\ `.trim()],
    ['words that look like an option', `"x' id:'M' tag:'t"`, `x' id:'M' tag:'t`],
  ]
  for (const [what, id, words] of quotes)
    test(`an ID with ${what} is drawn as written, also on its copy`, async () => {
      const source = graph('commit', 'branch b', `commit id:${id}`, 'checkout main', `cherry-pick id:${id}`, 'commit id:"M"')
      const { layouts, picture } = value(await compile(source))
      assert.deepEqual(picture.data.commits, [
        { branch: 'main', tags: [] }, { id: words, branch: 'b', tags: [] },
        { branch: 'main', tags: [], copies: words, parents: [0, 1] }, { id: 'M', branch: 'main', tags: [] },
      ])
      assert.deepEqual(texts(layouts.wide.picture), ['main', 'Copy of ' + words, 'M', 'b', words])
    })

  // Mermaid changes the quotes after an equals sign between < and >, wherever those are.
  const messages = [
    ['both kinds of quotes', String.raw`"It's \"done\""`, `It's "done"`],
    ['the start of a tag', `"> <b="`, '> <b='],
    ['both kinds of quotes and the start of a tag', String.raw`"It's \"done\" > <a="`, `It's "done" > <a=`],
  ]
  for (const [what, message, words] of messages)
    test(`a message with ${what} is drawn as written`, async () => {
      const { layouts, picture } = value(await compile(graph(`commit msg:${message}`, 'commit id:"Next" tag:"T"')))
      assert.deepEqual(picture.data.commits, [
        { message: words, branch: 'main', tags: [] }, { id: 'Next', branch: 'main', tags: ['T'] },
      ])
      assert.deepEqual(texts(layouts.wide.picture), ['main', words, 'Next', 'T'])
    })

  const blanks = [
    ['a blank ID gives way to the message', ['commit id:" " msg:"Label"'], ['main', 'Label'], ['Label, on main']],
    [
      'a copy of a commit without a name says which one it is',
      ['commit id:"A"', 'branch b', 'commit id:"&nbsp;"', 'checkout main', 'cherry-pick id:"&nbsp;"'],
      ['main', 'A', 'Copy of Commit 2', 'b'], ['A, on main', 'Commit 2, on b', 'Commit 2 copied to main'],
    ],
    [
      'a blank tag on a copy leaves only the copy label',
      ['commit id:"A"', 'branch b', 'commit id:"B"', 'checkout main', 'cherry-pick id:"B" tag:" "'],
      ['main', 'A', 'Copy of B', 'b', 'B'], ['A, on main', 'B, on b', 'B copied to main'],
    ],
  ]
  for (const [what, lines, drawn, list] of blanks)
    test(`${what}, in the drawing and in the list`, async () => {
      const diagram = value(await compile(graph(...lines)))
      assert.deepEqual(texts(diagram.layouts.wide.picture), drawn)
      const html = value(renderFigure(diagram, { instanceId: 'git', theme: 'light' }))
      assert.deepEqual([...html.matchAll(/<li>(.*?)<\/li>/g)].map(([, line]) => line), list)
    })

  test('100 long messages in Japanese are drawn when their fence is small enough', async () => {
    const message = '日'.repeat(80)
    const { layouts } = value(await compile(graph(...Array(100).fill(`commit msg:"${message}"`))))
    assert.equal(texts(layouts.compact.picture).filter(line => line !== 'main').join(''), message.repeat(100))
  })

  test('a copy that names an ID Mermaid made up is refused instead of drawn wrong', async () => {
    const source = graph('commit', 'branch b', 'commit', 'checkout main', 'commit', 'cherry-pick id:"1-3c6ef36"')
    const { code, at } = await problemOf(source)
    assert.equal(code, 'E_REFERENCE')
    assert.equal(at, '"1-3c6ef36"')
  })

  test('marks and HTML are words, and an entity is its character, in the drawing and in the data', async () => {
    const source = graph('commit id:"**a**<br>b"', 'commit id:"R&amp;D"')
    const { layouts, picture } = value(await compile(source))
    assert.deepEqual(picture.data.commits.map(({ id }) => id), ['**a**<br>b', 'R&D'])
    assert.deepEqual(texts(layouts.wide.picture), ['main', '**a**<br>b', 'R&D'])
  })
})

describe('mistakes', () => {
  const long = 'x'.repeat(81)
  const runsOn = 'Mermaid reads < and = in this text as HTML, and misses where the text ends.'
  const many = (count, line) => Array.from({ length: count }, (_, i) => line(i))
  const mistakes = [
    ['no commits', graph('branch b'), 'E_UNSUPPORTED', 'This Git graph has no commits.', 'gitGraph'],
    ['a merge of its own branch', graph('commit', 'merge main'), 'E_SYNTAX', /^Cannot merge main /, 'main'],
    ['an unknown branch', graph('commit', 'checkout "x y"'), 'E_REFERENCE', /^There is no branch x y to check out/, '"x y"'],
    ['an unknown merge', graph('commit', 'merge nope'), 'E_REFERENCE', /^There is no branch nope to merge/, 'nope'],
    ['an unknown commit', graph('commit', 'cherry-pick id:"zz"'), 'E_REFERENCE', /^There is no commit zz/, '"zz"'],
    [
      'a copy of a merge without a parent',
      graph('commit', 'branch b', 'commit', 'checkout main', 'commit', 'merge b id:"M"', 'checkout b', 'cherry-pick id:"M"'),
      'E_SYNTAX', /^M is a merge commit/, '"M"',
    ],
    ['a direction without its colon', 'gitGraph LR\ncommit', 'E_SYNTAX', /takes a : after it/, 'R'],
    ['an ID of 81 characters', graph(`commit id:"${long}"`), 'E_LIMIT', 'Text exceeds 80 code points.', long],
    ['a branch of 81 characters', graph('commit', 'branch ' + long), 'E_LIMIT', 'Text exceeds 80 code points.', long],
    ['101 commits', graph(...many(101, (i) => `commit id:"c${i}"`)), 'E_LIMIT', 'A diagram can have up to 100 commits.', 'commit id:"c100"'],
    ['13 branches', graph('commit', ...many(12, (i) => 'branch b' + i)), 'E_LIMIT', 'A diagram can have up to 12 branches.', 'branch b11'],
    ['a branch without a name', graph('commit', 'branch " "'), 'E_UNSUPPORTED', 'This branch has no name.', '" "'],
    [
      'a branch that shows the name of another',
      graph('commit', 'branch "a&amp;"', 'commit', 'branch "a&"', 'commit', 'merge "a&amp;"'),
      'E_UNSUPPORTED', 'Another branch is called “a&” too.', '"a&"',
    ],
    [
      'a branch that shows the name of the main one',
      graph('commit', 'branch " main"'), 'E_UNSUPPORTED', 'Another branch is called “main” too.', '" main"',
    ],
    [
      'a message that runs on into the next commit', graph('commit "rate <max="', 'commit "> 20"'),
      'E_SYNTAX', runsOn, '"rate <max="',
    ],
    [
      'an ID that runs on over a checkout',
      graph('commit', 'branch b', 'commit id:"> <b="', 'checkout main', 'commit id:"> ok"'),
      'E_SYNTAX', runsOn, '"> <b="',
    ],
    [
      'an ID that hides the branch a later line needs',
      graph('commit', 'commit id:"> <b="', 'branch b', 'commit id:"> ok"', 'checkout b'),
      'E_SYNTAX', runsOn, '"> <b="',
    ],
  ]
  for (const [what, source, code, message, at] of mistakes)
    test(`${what} is reported where it is`, async () => {
      const problem = await problemOf(source)
      assert.deepEqual([problem.code, problem.at.trim()], [code, at])
      if (typeof message === 'string') assert.equal(problem.message, message)
      else assert.match(problem.message, message)
      if (code === 'E_REFERENCE') assert.doesNotMatch(problem.message, /`/)
    })

  test('an ID that is used again after its commit was copied is reported at the second use', async () => {
    const source = graph('commit id:"X"', 'branch b', 'cherry-pick id:"X"', 'commit id:"X"')
    const { diagnostics } = await compile(source)
    const start = source.lastIndexOf('"X"')
    assert.deepEqual(diagnostics.map(({ code, message, range }) => [code, message, range.start, range.end]), [
      ['E_REFERENCE', 'The ID “X” is used again here, so the commit that was copied is gone.', start, start + 3],
    ])
  })

  test('an entity that never ends is refused without reading it over and over', () => {
    const source = graph(`commit id:"&${'a'.repeat(31_000)}"`)
    const times = Array.from({ length: 3 }, () => {
      const before = process.cpuUsage()
      const { ok, diagnostics } = parse(source)
      assert.deepEqual([ok, diagnostics[0].code], [false, 'E_LIMIT'])
      return process.cpuUsage(before).user / 1000
    })
    assert.ok(Math.min(...times) < 100, times + ' ms')
  })

  for (const name of ['', ' ', '&nbsp;', '&#1;'])
    test(`a main branch called "${name}" is ignored like other settings that can’t be used`, async () => {
      const source = `%%{init: ${JSON.stringify({ gitGraph: { mainBranchName: name } })}}%%\n` + graph('commit id:"ok"')
      const { warnings } = value(parse(source))
      const { options, data } = await pictureOf(source)
      assert.deepEqual([options, data.branches], [{}, ['main']])
      assert.deepEqual(warnings.map(({ code, message }) => [code, message]), [
        ['W_IGNORED', 'Relay ignores these settings: mainBranchName.'],
      ])
    })

  test('settings that can’t be used share one warning, where the first is', () => {
    const source = '%%{init: {"gitGraph": {"mainBranchName": " "}, "theme": "dark"}}%%\n' + graph('commit')
    assert.deepEqual(value(parse(source)).warnings.map(({ message, range }) => [message, range.start]),
      [['Relay ignores these settings: mainBranchName, theme.', 0]])
  })

  test('a directive Mermaid can’t read says nothing about commits', () => {
    const source = '%%{init: {bad: 123}}%%\n' + graph('commit')
    assert.deepEqual(value(parse(source)).warnings.map(({ message }) => message), ['Relay ignores these settings: init.'])
  })

  test('a graph can have 1000 tags and no more', async () => {
    const tagged = (count) => compile(graph('commit' + ' tag:"v"'.repeat(count)))
    value(await tagged(3))
    const split = graph(...many(2, (i) => `commit id:"${i}"` + ' tag:"v"'.repeat(501)))
    assert.equal((await compile(split)).diagnostics[0].code, 'E_LIMIT')
    const { diagnostics } = await tagged(1001)
    assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]),
      [['E_LIMIT', 'A diagram can have up to 1000 tags.']])
  })

  test('100 commits and 12 branches are drawn', async () => {
    const source = graph('commit', ...many(11, (i) => 'branch b' + i), ...many(99, () => 'commit msg:"Same"'))
    const { layouts, picture } = value(await compile(source))
    assert.deepEqual([picture.data.commits.length, picture.data.branches.length], [100, 12])
    assert.equal(texts(layouts.compact.picture).filter((words) => words.trim() === 'Same').length, 99)
  })

  test('an ID that is used again warns at each repeat and keeps the last commit', async () => {
    const source = graph('commit id:"a" msg:"One"', 'commit id:"a"', 'commit id:"a" msg:"Three"')
    const { picture, warnings } = value(parse(source))
    assert.deepEqual(picture.data.commits, [{ id: 'a', message: 'Three', branch: 'main', tags: [] }])
    assert.deepEqual(warnings.map(({ code, message, range }) => [code, message, source.slice(range.start, range.end)]), [
      ['W_IGNORED', 'Relay draws only the last commit called “a”. Lines 3, 4.', '"a"'],
    ])
  })
})

test('the main branch from the settings can be checked out and is first in the list', async () => {
  const source = '%%{init: {"gitGraph": {"mainBranchName": "trunk", "mainBranchOrder": 2}}}%%\n' +
    graph('commit', 'branch b order: 1', 'commit', 'checkout trunk', 'merge b')
  assert.deepEqual((await pictureOf(source)).data.branches, ['b', 'trunk'])
})

test('the rows are in the order of the settings, also where two orders are close', async () => {
  const source = '%%{init: {"gitGraph": {"mainBranchOrder": 1.001}}}%%\n' +
    graph('commit', 'branch other order: 1', 'commit')
  assert.deepEqual((await pictureOf(source)).data.branches, ['other', 'main'])
  const { svg } = value(await compile(source)).layouts.wide.picture
  const rowOf = (name) => +new RegExp(`<text [^>]*\\by="([-\\d.]+)"[^>]*>${name}<`).exec(svg)[1]
  assert.ok(rowOf('other') < rowOf('main'))
})

test('the list says what happened, with the message beside an ID', async () => {
  const source = graph(
    'commit id:"a1" msg:"Fix <totals>"', 'branch b', 'commit type: REVERSE tag:"x" tag:"y"', 'checkout main',
    'commit id:"c"', 'merge b id:"M"',
  )
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'git', theme: 'light' }))
  const list = /<ol>.*?<\/ol>/s.exec(html)[0]
  assert.equal(list, '<ol><li>a1: Fix &lt;totals&gt;, on main</li><li>Commit 2, on b, tagged x and y, undoes a change</li>' +
    '<li>c, on main</li><li>M: b merged into main</li></ol>')
  const spoken = /<desc[^>]*>(.*?)<\/desc>/s.exec(value(renderSvg(value(await compile(source)), { layout: 'wide' })))[1]
  assert.match(spoken, /a1: Fix &lt;totals&gt;, on main\. Commit 2, on b, tagged x and y, undoes a change\. c, on main\. M: b merged into main\./)
})

test('the words name the branches without a commit', async () => {
  const wordsOf = async (...lines) => {
    const scene = value(await compile(graph(...lines)))
    const html = value(renderFigure(scene, { instanceId: 'git', theme: 'light' }))
    return [/<\/ol>(.*?)<\/div>/s.exec(html)[1], /<desc[^>]*>(.*?)<\/desc>/s.exec(value(renderSvg(scene)))[1]]
  }
  assert.deepEqual(await wordsOf('commit', 'branch docs', 'branch help'),
    ['<p>No commits on docs and help.</p>', 'Commit 1, on main. No commits on docs and help.'])
  assert.deepEqual(await wordsOf('commit'), ['', 'Commit 1, on main.'])
})

test('an empty tag isn’t drawn, and a message over two lines is drawn on one', async () => {
  const source = graph('commit id:"A" tag:"" tag:"B"', 'commit msg:"Fix\n   the totals"')
  const { layouts, picture } = value(await compile(source))
  assert.deepEqual(texts(layouts.compact.picture), ['A', 'main', 'B', 'Fix the totals'])
  assert.deepEqual(picture.data.commits.map(({ tags }) => tags), [['B'], []])
})

test('a level label is centered above its commit, whatever its ID says', async () => {
  const source = '%%{init: {"gitGraph": {"rotateCommitLabel": false}}}%%\n' + graph('commit id:"rotate(WWWW"')
  const { svg } = value(await compile(source)).layouts.wide.picture
  const [, center] = /<circle cx="([^"]*)"/.exec(svg)
  assert.match(svg, new RegExp(`<text x="${center}" [^>]*text-anchor="middle"[^>]*>rotate`))
})

const junctions = {
  'two forks': graph('commit id:"Start"', 'branch cart', 'commit id:"Add a cart"', 'checkout main',
    'branch search', 'commit id:"Add search"', 'checkout main', 'merge cart', 'merge search'),
  'two forks after a label': graph('commit id:"Start"', 'branch develop', 'commit id:"Common branch"',
    'branch cart', 'commit id:"Add a cart"', 'checkout develop', 'branch search', 'commit id:"Add search"',
    'checkout develop', 'merge cart', 'merge search'),
  'fork after a merge': graph('commit id:"Start"', 'branch develop', 'commit id:"Work"', 'checkout main',
    'merge develop', 'branch hotfix', 'commit id:"Fix"', 'checkout main', 'merge hotfix'),
  'merges both ways': graph('commit id:"Start"', 'branch dev', 'commit id:"Work"', 'checkout main',
    'merge dev', 'checkout dev', 'merge main'),
  'feature and hotfix': graph('commit id:"Start"', 'branch develop', 'commit id:"Plan"', 'branch feature',
    'commit id:"Search"', 'checkout develop', 'merge feature', 'checkout main', 'merge develop',
    'branch hotfix', 'commit id:"Fix"', 'checkout main', 'merge hotfix', 'checkout develop', 'merge main'),
}

// Sample the ink in paint order. A real crossing has another line passing through both sides of this one.
function missingInk(root) {
  const paths = [...root.querySelectorAll('path[stroke-width="2"]')]
  const paint = [...root.querySelectorAll('path[stroke], rect[data-fill=paper]')].reverse()
  const visible = point => paint.find(shape => {
    const local = point.matrixTransform(shape.getCTM().inverse().multiply(root.querySelector('.face').getCTM()))
    return shape.tagName === 'rect' ? shape.isPointInFill(local) : shape.isPointInStroke(local)
  })
  const holes = []
  for (const path of paths) {
    const length = path.getTotalLength()
    for (let i = 10; i < length - 10; i++) {
      const point = path.getPointAtLength(i)
      if (paths.includes(visible(point))) continue
      const next = path.getPointAtLength(i + 1)
      const dx = next.x - point.x
      const dy = next.y - point.y
      const crosses = paths.some(other => {
        if (other === path) return false
        for (let d = -12; d <= 12; d++) {
          const x = point.x + d * dx
          const y = point.y + d * dy
          if (other.isPointInStroke(new DOMPoint(x - 8 * dy, y + 8 * dx)) &&
              other.isPointInStroke(new DOMPoint(x + 8 * dy, y - 8 * dx))) return true
        }
        return false
      })
      if (!crosses) {
        holes.push([path.getAttribute('d'), point.x, point.y])
        break
      }
    }
  }
  return holes
}

describe('in a browser', () => {
  let browser
  before(async () => { browser = await chromium.launch() })
  after(() => browser?.close())

  for (const [name, source] of Object.entries(junctions))
    test(`every track stays connected through ${name} across and down`, async t => {
      const diagram = value(await prepare(value(parse(source)), 1088))
      const page = await browser.newPage()
      t.after(() => page.close())
      for (const layout of ['wide', 'compact']) {
        await page.setContent(value(renderSvg(diagram, { layout })))
        const drawing = page.locator('[data-node=picture]')
        const dots = drawing.locator('.face > circle[r="9"][data-fill=face]')
        const points = await dots.evaluateAll(all => all.map(c => [c.cx.baseVal.value, c.cy.baseVal.value]))
        assert.equal(points.length, diagram.picture.data.commits.length)
        assert.equal(points[0][0] < points[1][0] && points[1][0] - points[0][0] > 36, layout === 'wide')
        const lines = await drawing.locator('path[stroke-width="2"]').evaluateAll(paths =>
          paths.map(path => [0, path.getTotalLength()].map(at => {
            const point = path.getPointAtLength(at)
            return [point.x, point.y]
          })))
        const matches = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1
        for (const [i, commit] of diagram.picture.data.commits.entries()) {
          for (const parent of commit.parents ?? (i ? [i - 1] : []))
            assert.ok(lines.some(([a, b]) => matches(a, points[parent]) && matches(b, points[i])),
              `${layout} has no track from ${parent} to ${i}`)
        }
        assert.deepEqual(await drawing.evaluate(missingInk), [], layout)
      }
    })

  test('two forks take separate channels even beside a label', async t => {
    const page = await browser.newPage()
    t.after(() => page.close())
    const diagram = value(await compile(junctions['two forks after a label']))
    for (const layout of ['wide', 'compact']) {
      await page.setContent(value(renderSvg(diagram, { layout })))
      const positions = await page.locator('[data-node=picture]').evaluate((root, wide) => {
        const dots = [...root.querySelectorAll('.face > circle[r="9"][data-fill=face]')]
        const along = wide ? 'y' : 'x'
        const across = wide ? 'x' : 'y'
        const start = dots[1].getBBox()
        const end = dots[2].getBBox()
        const halfway = (start[along] + end[along]) / 2 + 9
        const channels = []
        for (const line of root.querySelectorAll('path[stroke-width="2"]')) {
          const origin = line.getPointAtLength(0)
          if (!dots[1].isPointInFill(origin)) continue
          for (let d = 0; d < line.getTotalLength(); d++) {
            const point = line.getPointAtLength(d)
            if (Math.abs(point[along] - halfway) > 0.5) continue
            channels.push(point[across])
            break
          }
        }
        return channels
      }, layout === 'wide')
      assert.equal(positions.length, 2)
      assert.ok(Math.abs(positions[0] - positions[1]) > 12, positions.join(', '))
    }
  })

  test('the Playground worker draws a history inside a part', async t => {
    const server = webServer()
    t.after(() => server.close())
    await new Promise(done => server.listen(0, '127.0.0.1', done))
    const page = await browser.newPage()
    t.after(() => page.close())
    page.setDefaultTimeout(8000)
    await page.goto('http://127.0.0.1:' + server.address().port + '/relay/')
    await page.locator('[data-pg=status][data-state=ready]').waitFor()
    const fence = body => ['```mermaid', body, '```'].join('\n')
    const shop = fence('flowchart LR\nshop --> support[Support]\n%%@relay 1\n%%@view shop "Shop"')
    const git = fence(typeExamples.gitGraph.source.replace(/%%@view .*/, '%%@view shop.support'))
    await page.getByRole('textbox', { name: 'Diagram source' }).fill(shop + '\n\n' + git)
    const article = page.locator('[data-pg=article]')
    await article.getByRole('button', { name: 'Explore Support' }).first().click()
    await article.locator('[data-node=picture]:visible').getByText('Card form', { exact: true }).first().waitFor()
  })

  /** Lists the labels, tags and branch names that cover each other, by their words. */
  async function covered(diagram, layout) {
    const page = await browser.newPage()
    try {
      await page.setContent(value(renderSvg(diagram, { layout })))
      return await page.evaluate(() => {
        const cornersOf = (element) => {
          const { x, y, width, height } = element.getBBox()
          const matrix = element.getScreenCTM()
          return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]]
            .map(([left, top]) => new DOMPoint(left, top).matrixTransform(matrix))
        }
        const things = [...document.querySelectorAll('text')].map(text => ({
          words: text.textContent, ground: cornersOf(text),
        }))
        const isApart = (a, b) => [a, b].filter(shape => shape.length > 1).some((shape) => shape.some((from, i) => {
          const to = shape[(i + 1) % 4]
          const along = ({ x, y }) => (to.y - from.y) * x - (to.x - from.x) * y
          const [first, second] = [a.map(along), b.map(along)]
          // A text box is the font's whole line, and macOS's is a little taller than the letters.
          const least = Math.hypot(to.x - from.x, to.y - from.y)
          return Math.max(...first) <= Math.min(...second) + least || Math.max(...second) <= Math.min(...first) + least
        }))
        const found = []
        for (const [i, one] of things.entries())
          for (const other of things.slice(i + 1))
            if (!isApart(one.ground, other.ground)) found.push([one.words, other.words])
        const box = document.querySelector('svg').getBoundingClientRect()
        const shapes = [...document.querySelector('[data-node=picture]').querySelectorAll('path, rect, circle, polygon')]
        for (const shape of [...shapes, ...document.querySelectorAll('text')]) {
          const b = shape.getBoundingClientRect()
          if (b.left < box.left - 1 || b.right > box.right + 1 || b.top < box.top - 1 || b.bottom > box.bottom + 1)
            found.push([shape.outerHTML, 'outside'])
        }
        for (const { words, ground } of things) {
          const inside = shape => {
            const b = shape.getBoundingClientRect()
            return ground.every(p => p.x >= b.left - 1 && p.x <= b.right + 1 &&
              p.y >= b.top - 1 && p.y <= b.bottom + 1)
          }
          const plate = shapes.find(shape => shape.tagName === 'rect' && shape.hasAttribute('rx') &&
            !shape.hasAttribute('transform') && inside(shape))
          for (const shape of shapes) {
            const b = shape.getBoundingClientRect()
            if (ground.every(p => p.x < b.left) || ground.every(p => p.x > b.right) ||
                ground.every(p => p.y < b.top) || ground.every(p => p.y > b.bottom)) continue
            if (shape.tagName !== 'path') {
              if (inside(shape) || isApart(cornersOf(shape), ground)) continue
              if (plate && shape.tagName === 'rect' && shape.getAttribute('x') === plate.getAttribute('x')) continue
              found.push([words, shape.outerHTML])
              continue
            }
            if (plate && (shape.compareDocumentPosition(plate) & Node.DOCUMENT_POSITION_FOLLOWING)) continue
            const matrix = shape.getScreenCTM()
            const length = shape.getTotalLength()
            for (let i = 0; i <= length; i += 2) {
              const point = shape.getPointAtLength(i).matrixTransform(matrix)
              if (!isApart(ground, [point])) {
                found.push([words, shape.outerHTML])
                break
              }
            }
          }
        }
        return { count: things.length, found }
      })
    } finally {
      await page.close()
    }
  }

  const settings = (options) => `%%{init: ${JSON.stringify({ gitGraph: options })}}%%\n`
  const largeTags = `%%{init: ${JSON.stringify({ themeVariables: { tagLabelFontSize: 24 } })}}%%\n`
  /** Commits on two branches with a merge and a copy, each with this many tags. */
  const tagged = (count, word) => {
    const tags = ` tag:"${word}"`.repeat(count)
    return [
      'commit id:"A"' + tags, 'commit id:"B"' + tags, 'branch b', 'commit id:"C"' + tags, 'checkout main',
      'commit id:"D"' + tags, 'merge b' + tags, 'cherry-pick id:"C"' + tags,
    ]
  }
  const crowded = graph(
    'commit id:"Fix the totals of every order since March"', 'branch payments/with-a-long-name',
    'commit id:"WMWMWMWM" tag:"One"', 'commit msg:"注文の合計を直す"', 'checkout main', 'commit id:"Then the bills"',
    'cherry-pick id:"WMWMWMWM"', 'commit', 'commit', 'merge payments/with-a-long-name id:"Big merge" tag:"v2"',
  )
  const hard = {
    'the fixture': typeExamples.gitGraph.source,
    'turned labels': graph(...Array.from({ length: 8 }, (_, i) => `commit id:"Version number ${i}"`)),
    'a version past turned labels': graph(...Array.from({ length: 8 }, (_, i) =>
      `commit id:"Version number ${i}"` + (i === 2 ? ' tag:"Launch"' : ''))),
    'a fork below the second lane': graph('commit id:"A"', 'branch a', 'commit id:"Fix"',
      'branch b', 'commit id:"Ship"', 'checkout a', 'merge b'),
    'long names': crowded,
    'long names with level labels': settings({ rotateCommitLabel: false }) + crowded,
    'long names without branch names': settings({ showBranches: false }) + crowded,
    'long names with parallel commits': settings({ parallelCommits: true }) + crowded,
    'long names down with parallel commits': settings({ parallelCommits: true }) + crowded.replace('gitGraph', 'gitGraph TB:'),
    'long names up': crowded.replace('gitGraph', 'gitGraph BT:'),
    'a wide tag on the first commit': graph('commit tag:"The very first version we sold"', 'commit'),
    'level labels side by side': settings({ rotateCommitLabel: false }) + graph('commit id:"First version"', 'commit id:"Second version"'),
    'two large tags across': largeTags + graph('commit id:"A" tag:"One" tag:"Two"', 'commit id:"B"', 'commit id:"C" tag:"Three"'),
    'two large tags above a label': largeTags +
      graph('commit id:"Fix the totals"', 'commit id:"Fix the totals again"', 'branch b', 'commit tag:"a" tag:"b"'),
    'two large tags down': largeTags + graph(...tagged(2, 'One')).replace('gitGraph', 'gitGraph TB:'),
    'empty tags down': graph('commit id:"A" tag:"One" tag:"" tag:""', 'commit id:"B" tag:"Two"').replace('gitGraph', 'gitGraph TB:'),
    'three tags down': graph(...tagged(3, 'One')).replace('gitGraph', 'gitGraph TB:'),
    'five tags up': graph(...tagged(5, 'One')).replace('gitGraph', 'gitGraph BT:'),
    'three tags down with parallel commits': settings({ parallelCommits: true }) +
      graph(...tagged(3, 'X')).replace('gitGraph', 'gitGraph TB:'),
    'three tags up with parallel commits': settings({ parallelCommits: true }) +
      graph(...tagged(3, 'X')).replace('gitGraph', 'gitGraph BT:'),
    'two tags above a label': graph('commit id:"Fix the totals"', 'commit id:"Fix the totals again"', 'branch b', 'commit tag:"a" tag:"b"'),
  }
  for (const [what, source] of Object.entries(hard))
    test(`nothing covers anything in ${what}`, async () => {
      const diagram = value(await prepare(value(parse(source)), 720))
      for (const shown of ['wide', 'compact']) {
        const { count, found } = await covered(diagram, shown)
        assert.ok(count > 1)
        assert.deepEqual(found, [], shown)
      }
    })

  test('nothing covers anything in Mermaid’s own examples', async () => {
    for (const { id, source } of docsExamples('gitGraph')) {
      const diagram = value(await prepare(value(parse(source)), 720))
      for (const shown of ['wide', 'compact']) assert.deepEqual((await covered(diagram, shown)).found, [], id)
    }
  })
})

/** Whether branches are beside each other, which they are when a graph goes down or up. */
const goesDown = ({ picture }) => {
  const [first, second] = [...picture.svg.matchAll(/<circle cx="([^"]*)" [^>]*r="9" fill="@face"/g)]
  return first[1] === second[1]
}

test('a graph across that would be too small to read goes down', async () => {
  const commits = Array.from({ length: 40 }, (_, i) => `commit id:"c${i}"`)
  assert.equal(goesDown(value(await compile(graph(...commits, 'branch b', 'commit'))).layouts.wide), true)
})

test('an author’s color for a branch and its tag text changes only when it can’t be read', async () => {
  const theme = { git1: '#0a7d4f', tagLabelColor: '#dfe8e4' }
  const source = `%%{init: ${JSON.stringify({ themeVariables: theme })}}%%\n` + typeExamples.gitGraph.source
  const diagram = value(await compile(source))
  const svg = value(renderSvg(diagram, { layout: 'wide', theme: 'light' }))
  assert.match(svg, /<rect [^>]*fill="#0a7d4f"/)
  assert.match(svg, /<text [^>]*fill="#121816"[^>]*>Trial</)
  const dark = value(renderSvg(diagram, { layout: 'wide', theme: 'dark' }))
  assert.match(dark, /<text [^>]*fill="#dfe8e4"[^>]*>Trial</)
})

test('tags end below a commit of the branch above that has no label', async () => {
  const tags = [1, 2, 3, 4, 5].map((i) => ` tag:"${i}"`).join('')
  const source = '%%{init: {"gitGraph": {"parallelCommits": true}}}%%\n' +
    graph('commit', 'branch dev', 'commit' + tags, 'checkout main', 'commit')
  const { layouts } = value(await compile(source))
  const { svg } = layouts.wide.picture
  const tops = [...svg.split('<g transform="translate(')[0].matchAll(/<polygon points="([^"]*)"/g)]
    .map(([, points]) => Math.min(...points.split(' ').map((point) => Number(point.split(',')[1]))))
  const [main] = [...svg.matchAll(/<circle cx="[^"]*" cy="([^"]*)" r="9"/g)].map(([, y]) => Number(y)).sort((a, b) => a - b)
  assert.equal(tops.length, 5)
  assert.ok(Math.min(...tops) > main + 8, `${tops} under ${main}`)
})

test('a size with many digits is drawn at that size', async () => {
  const theme = { commitLabelFontSize: 13.3333333, tagLabelFontSize: 13.3333333 }
  const source = `%%{init: ${JSON.stringify({ themeVariables: theme })}}%%\n` + graph('commit id:"A" tag:"B"')
  const { layouts } = value(await compile(source))
  for (const { picture } of Object.values(layouts))
    for (const words of ['A', 'B']) assert.match(picture.svg, new RegExp(`<text [^>]*font-size="13.33"[^>]*>${words}<`))
})

test('branches from one commit leave before the next commit on its row, and never cross each other', async () => {
  const later = (...names) => names.map((id) => `commit id:"${id}"`)
  const sources = [
    ['main', graph('commit', 'branch a', 'checkout main', 'branch b', 'checkout main', 'branch c', 'checkout main',
      'branch d', 'checkout main', ...Array(5).fill('commit'), ...['a', 'b', 'c', 'd'].flatMap((b) => ['checkout ' + b, 'commit']))],
    ['develop', graph('commit id:"Start"', 'branch develop', 'commit id:"Set up the app"', 'branch login', 'checkout develop',
      'branch search', 'checkout develop', 'branch billing', 'checkout develop', ...later('Logs', 'Lint', 'Docs'),
      ...['login', 'search', 'billing'].flatMap((b) => ['checkout ' + b, 'commit']))],
  ]
  for (const [branch, source] of sources) {
    const { picture, layouts } = value(await compile(source))
    const { commits, branches } = picture.data
    const drawing = layouts.wide.picture.svg
    const places = [...drawing.matchAll(/<circle cx="([^"]*)" cy="([^"]*)" r="9" fill="@face"/g)]
      .map(([, x, y]) => [Number(x), Number(y)]).slice(0, commits.length)
    const row = places.filter((_, i) => commits[i].branch === branch)
    const from = row[0]
    const lines = [...drawing.matchAll(/<path d="([^"]*)"(?![^>]*transform)[^>]*stroke-width="2"/g)]
      .map(([, d]) => [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]))
      .filter(([[x, y]]) => x === from[0] && y === from[1])
    const forks = lines.map((points) => [points.find(([, y]) => y !== from[1])?.[0], points.at(-1)[1]])
      .filter(([x]) => x !== undefined).sort((a, b) => a[1] - b[1])
    assert.equal(forks.length, branches.length - branches.indexOf(branch) - 1)
    for (const [i, [x]] of forks.entries()) {
      assert.ok(x < row[1][0] - 9, `a branch leaves at ${x}, after the commit at ${row[1][0]}`)
      if (i) assert.ok(x < forks[i - 1][0], 'a lower branch leaves first')
    }
  }
})

test('two copies that go opposite ways between the same two branches never share their dots', async () => {
  const source = graph('commit id:"Start"', 'branch one', 'commit id:"Fix one"', 'checkout main', 'branch two',
    'commit id:"Fix two"', 'checkout one', 'cherry-pick id:"Fix two"', 'checkout two', 'cherry-pick id:"Fix one"')
  const { svg } = value(await compile(source)).layouts.compact.picture
  const dots = [...svg.matchAll(/<path d="M([\d.]+),[\d.]+[^"]*"[^>]*stroke-dasharray/g)].map(([d]) =>
    [...d.matchAll(/([\d.]+),[\d.]+/g)].map(([, x]) => Number(x)))
  const upright = dots.slice(0, 2).map((xs) => xs.find((x, i) => xs.indexOf(x) !== i && x !== xs[0] && x !== xs.at(-1)))
  assert.ok(Math.abs(upright[0] - upright[1]) >= 6, String(upright))
})

test('the list says which commit its author marked', async () => {
  const view = value(parse(graph('commit id:"A" type: HIGHLIGHT', 'commit id:"B" type: REVERSE')))
  assert.match(pictureWords(view).html, /A, on main, marked by the author<.*B, on main, undoes a change</)
})
