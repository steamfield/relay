/** Git graphs an author could write that are hard to label, to arrange or to say in words. */
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile } from 'relay-diagrams'
import { parse } from 'relay-diagrams/source'
import { renderFigure, renderSvg } from 'relay-diagrams/render'
import { value } from './fixtures.mjs'
import { docsExamples } from './pictures-fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const graph = (...lines) => ['gitGraph', ...lines].join('\n')
const pictureOf = async (source) => value(await compile(source)).picture
const commitsOf = async (source) => (await pictureOf(source)).data.commits
/** What each statement of the source Mermaid gets has at its end. */
const drawnLines = async (source) => (await pictureOf(source)).source.split('\n').slice(1)

async function problemOf(source) {
  const result = await compile(source)
  assert.equal(result.ok, false)
  const [{ code, message, range }] = result.diagnostics
  return { code, message, at: source.slice(range.start, range.end) }
}
const texts = ({ svg }) =>
  [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(([, words]) => words.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&'))

describe('labels that Relay adds', () => {
  test('the fixture gives its data and the source for Mermaid', async () => {
    const { data, source } = await pictureOf(typeExamples.gitGraph.source)
    const { picture } = typeExamples.gitGraph.view
    assert.deepEqual([data, source], [picture.data, picture.source])
  })

  test('two equal messages both stay, and commits with neither have IDs of blanks', async () => {
    const source = graph('commit "Fix"', 'commit msg:"Fix"', 'commit', 'commit id:""')
    assert.deepEqual(await drawnLines(source), [
      'commit "Fix" id:"Fix"', 'commit msg:"Fix" id:"Fix "', 'commit id:" "', 'commit id:"" id:"  "',
    ])
    assert.deepEqual(await commitsOf(source), [
      { message: 'Fix', branch: 'main', tags: [] }, { message: 'Fix', branch: 'main', tags: [] },
      { branch: 'main', tags: [] }, { branch: 'main', tags: [] },
    ])
  })

  test('a message that is the ID of a later commit gives way, and a copy still finds that commit', async () => {
    const source = graph(
      'commit msg:"a"', 'branch b', 'commit id:"a"', 'checkout main', 'cherry-pick id:"a"', 'commit',
    )
    assert.deepEqual(await drawnLines(source), [
      'commit msg:"a" id:"a "', 'branch b', 'commit id:"a"', 'checkout main', 'cherry-pick id:"a" tag:"Copy of a"',
      'commit id:" "',
    ])
    assert.equal((await commitsOf(source))[2].copies, 'a')
  })

  test('a merge and a copy never say what Mermaid makes up', async () => {
    const source = graph(
      'commit id:"A"', 'branch b', 'commit id:"M" msg:"Card form"', 'commit id:" "', 'checkout main', 'merge b',
      'branch c', 'commit id:"C"', 'cherry-pick id:" " tag:""', 'cherry-pick id:"M" tag:"Kept"',
    )
    const { data, source: drawn } = await pictureOf(source)
    assert.deepEqual(data.commits.slice(3), [
      { branch: 'main', tags: [], merges: 'b' },
      { id: 'C', branch: 'c', tags: [] },
      { branch: 'c', tags: [], copies: 'Commit 3' },
      { branch: 'c', tags: ['Kept'], copies: 'M' },
    ])
    assert.equal(drawn, source)
  })

  const quotes = [
    ['one kind of quotes', `'Say "hi"'`, 'Say "hi"', `'Copy of Say "hi"'`],
    ['both kinds', String.raw`"It's \"done\""`, `It's "done"`, `"Copy of It's done"`],
    ['a backslash at the end', String.raw`"C:\\"`, String.raw`C:\ `.trim(), String.raw`"Copy of C:\\"`],
    ['words that look like an option', `"x' id:'M' tag:'t"`, `x' id:'M' tag:'t`, `"Copy of x' id:'M' tag:'t"`],
  ]
  for (const [what, id, words, tag] of quotes)
    test(`an ID with ${what} can’t end the tag of its copy`, async () => {
      const source = graph('commit', 'branch b', `commit id:${id}`, 'checkout main', `cherry-pick id:${id}`, 'commit id:"M"')
      const { data } = await pictureOf(source)
      assert.deepEqual(data.commits, [
        { branch: 'main', tags: [] }, { id: words, branch: 'b', tags: [] },
        { branch: 'main', tags: [], copies: words }, { id: 'M', branch: 'main', tags: [] },
      ])
      assert.equal((await drawnLines(source))[4], `cherry-pick id:${id} tag:${tag}`)
    })

  test('a message keeps its own quotes when it becomes the label', async () => {
    const message = String.raw`"It's \"done\""`
    const { source, data } = await pictureOf(graph(`commit msg:${message}`))
    assert.equal(source, graph(`commit msg:${message} id:${message}`))
    assert.equal(data.commits[0].message, `It's "done"`)
  })

  test('a message that makes a tag with its own copy is still drawn as written', async () => {
    // Mermaid changes the quotes after an equals sign between < and >, wherever those are.
    const source = graph('commit msg:"> <b="', 'commit id:"Next" tag:"T"')
    const { layouts, picture } = value(await compile(source))
    assert.deepEqual(picture.data.commits, [
      { message: '> <b=', branch: 'main', tags: [] }, { id: 'Next', branch: 'main', tags: ['T'] },
    ])
    assert.deepEqual(texts(layouts.wide.picture), ['main', '> <b=', 'Next', 'T'])
  })

  test('a copy that names an ID Mermaid made up is refused instead of drawn wrong', async () => {
    const source = graph('commit', 'branch b', 'commit', 'checkout main', 'commit', 'cherry-pick id:"1-3c6ef36"')
    const { code, message } = await problemOf(source)
    assert.match(code, /^E_(?:UNSUPPORTED|REFERENCE)$/)
    assert.ok(message)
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
    ['a direction without its colon', 'gitGraph LR\ncommit', 'E_SYNTAX', /takes a `:`/, 'R'],
    ['an ID of 81 characters', graph(`commit id:"${long}"`), 'E_LIMIT', 'Text exceeds 80 code points.', long],
    ['a branch of 81 characters', graph('commit', 'branch ' + long), 'E_LIMIT', 'Text exceeds 80 code points.', long],
    ['101 commits', graph(...many(101, (i) => `commit id:"c${i}"`)), 'E_LIMIT', 'A diagram can have up to 100 commits.', 'commit id:"c100"'],
    ['13 branches', graph('commit', ...many(12, (i) => 'branch b' + i)), 'E_LIMIT', 'A diagram can have up to 12 branches.', 'branch b11'],
    ['a branch without a name', graph('commit', 'branch " "'), 'E_UNSUPPORTED', 'This branch has no name.', '" "'],
  ]
  for (const [what, source, code, message, at] of mistakes)
    test(`${what} is reported where it is`, async () => {
      const problem = await problemOf(source)
      assert.deepEqual([problem.code, problem.at.trim()], [code, at])
      if (typeof message === 'string') assert.equal(problem.message, message)
      else assert.match(problem.message, message)
      if (code === 'E_REFERENCE') assert.doesNotMatch(problem.message, /`/)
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

test('the list says what happened, with the message beside an ID', async () => {
  const source = graph(
    'commit id:"a1" msg:"Fix <totals>"', 'branch b', 'commit type: REVERSE tag:"x" tag:"y"', 'checkout main',
    'commit id:"c"', 'merge b id:"M"',
  )
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'git', theme: 'light' }))
  const list = /<ol>.*?<\/ol>/s.exec(html)[0]
  assert.equal(list, '<ol><li>a1: Fix &lt;totals&gt;, on main</li><li>Commit 2, on b, tagged x and y, undone</li>' +
    '<li>c, on main</li><li>M: b merged into main</li></ol>')
  const spoken = /<desc[^>]*>(.*?)<\/desc>/s.exec(value(renderSvg(value(await compile(source)), { layout: 'wide' })))[1]
  assert.match(spoken, /a1: Fix &lt;totals&gt;, on main\. Commit 2, on b, tagged x and y, undone\. c, on main\. M: b merged into main\./)
})

test('an empty tag isn’t drawn, and a message over two lines is drawn on one', async () => {
  const source = graph('commit id:"A" tag:"" tag:"B"', 'commit msg:"Fix\n   the totals"')
  const { layouts, picture } = value(await compile(source))
  assert.deepEqual(texts(layouts.compact.picture), ['main', 'A', 'B', 'Fix the totals'])
  assert.deepEqual(picture.data.commits.map(({ tags }) => tags), [['B'], []])
})

describe('in a browser', () => {
  let browser
  before(async () => { browser = await chromium.launch() })
  after(() => browser?.close())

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
        // A label and a name have a ground before them, and a tag has a polygon and a circle.
        const things = [...document.querySelectorAll('text')].flatMap((text) => {
          const group = text.parentElement.querySelector(':scope > rect') ?? text.parentElement.previousElementSibling
          const ground = text.previousElementSibling?.tagName === 'circle'
            ? text.previousElementSibling.previousElementSibling : group
          return ground ? [{ words: text.textContent, text: cornersOf(text), ground: cornersOf(ground) }] : []
        })
        const isApart = (a, b) => [a, b].some((shape) => shape.some((from, i) => {
          const to = shape[(i + 1) % 4]
          const along = ({ x, y }) => (to.y - from.y) * x - (to.x - from.x) * y
          const [first, second] = [a.map(along), b.map(along)]
          const least = 0.5 * Math.hypot(to.x - from.x, to.y - from.y)
          return Math.max(...first) <= Math.min(...second) + least || Math.max(...second) <= Math.min(...first) + least
        }))
        const found = []
        for (const [i, one] of things.entries())
          for (const other of things.slice(i + 1))
            if (!isApart(one.ground, other.ground)) found.push([one.words, other.words])
        for (const { words, text, ground } of things) {
          const [least, most] = [Math.min, Math.max].map((pick) => pick(...ground.map(({ x }) => x)))
          if (text.some(({ x }) => x < least - 0.5 || x > most + 0.5)) found.push([words, 'its own ground'])
        }
        return { count: things.length, found }
      })
    } finally {
      await page.close()
    }
  }

  const settings = (options) => `%%{init: ${JSON.stringify({ gitGraph: options })}}%%\n`
  const crowded = graph(
    'commit id:"Fix the totals of every order since March"', 'branch payments/with-a-long-name',
    'commit id:"WMWMWMWM" tag:"One"', 'commit msg:"注文の合計を直す"', 'checkout main', 'commit id:"Then the bills"',
    'cherry-pick id:"WMWMWMWM"', 'commit', 'commit', 'merge payments/with-a-long-name id:"Big merge" tag:"v2"',
  )
  const hard = {
    'the fixture': typeExamples.gitGraph.source,
    'long names': crowded,
    'long names with level labels': settings({ rotateCommitLabel: false }) + crowded,
    'long names without branch names': settings({ showBranches: false }) + crowded,
    'long names with parallel commits': settings({ parallelCommits: true }) + crowded,
    'long names down with parallel commits': settings({ parallelCommits: true }) + crowded.replace('gitGraph', 'gitGraph TB:'),
    'long names up': crowded.replace('gitGraph', 'gitGraph BT:'),
    'a wide tag on the first commit': graph('commit tag:"The very first version we sold"', 'commit'),
    'level labels side by side': settings({ rotateCommitLabel: false }) + graph('commit id:"First version"', 'commit id:"Second version"'),
    'two tags above a label': graph('commit id:"Fix the totals"', 'commit id:"Fix the totals again"', 'branch b', 'commit tag:"a" tag:"b"'),
  }
  for (const [what, source] of Object.entries(hard))
    test(`nothing covers anything in ${what}`, async () => {
      const diagram = value(await compile(source))
      for (const shown of ['wide', 'compact']) {
        const { count, found } = await covered(diagram, shown)
        assert.ok(count > 1)
        assert.deepEqual(found, [], shown)
      }
    })

  test('nothing covers anything in Mermaid’s own examples', async () => {
    for (const { id, source } of docsExamples('gitGraph')) {
      const diagram = value(await compile(source))
      for (const shown of ['wide', 'compact']) assert.deepEqual((await covered(diagram, shown)).found, [], id)
    }
  })
})

/** Whether branches are beside each other, which they are when a graph goes down or up. */
const goesDown = ({ picture }) => {
  const [first, second] = [...picture.svg.matchAll(/<line x1="([^"]*)" y1="[^"]*" x2="([^"]*)"/g)]
  return first[1] === first[2] && second[1] === second[2]
}

test('two wide tags on neighbors send the drawing down, and narrow ones don’t', async () => {
  const tagged = (one, two) => graph(`commit tag:"${one}"`, `commit tag:"${two}"`, 'branch b', 'commit')
  assert.equal(goesDown(value(await compile(tagged('First version', 'Second version'))).layouts.wide), true)
  assert.equal(goesDown(value(await compile(tagged('v1', 'v2'))).layouts.wide), false)
})

test('a graph across that would be too small to read goes down', async () => {
  const commits = Array.from({ length: 40 }, (_, i) => `commit id:"c${i}"`)
  assert.equal(goesDown(value(await compile(graph(...commits, 'branch b', 'commit'))).layouts.wide), true)
})

test('a commit without a label has no ground, which would cover a line', async () => {
  const { layouts } = value(await compile(graph('commit id:"A"', 'commit', 'commit')))
  assert.equal(layouts.wide.picture.svg.match(/<rect [^>]*fill="@paper"/g).length, 1)
})

test('a box around a branch’s name is as high as before when branches are moved apart', async () => {
  const boxes = ({ picture }) =>
    [...picture.svg.matchAll(/<rect [^>]*height="([^"]*)" rx="4"/g)].map(([, height]) => Number(height))
  const { layouts } = value(await compile(typeExamples.gitGraph.source))
  assert.deepEqual(boxes(layouts.wide), [21.25, 21.25])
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
