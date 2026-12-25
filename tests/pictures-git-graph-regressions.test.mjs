/** Git graphs an author could write that are hard to label, to arrange or to say in words. */
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile, prepare } from '@steamfield/relay'
import { parse } from '@steamfield/relay/source'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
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

  test('two equal messages both stay, and commits without an ID get a short one of their own', async () => {
    const source = graph('commit "Fix"', 'commit msg:"Fix"', 'commit', 'commit id:""')
    assert.deepEqual(await drawnLines(source), [
      `commit "Fix" id:'1'`, `commit msg:"Fix" id:'2'`, `commit id:'3'`, `commit id:"" id:'4'`,
    ])
    assert.deepEqual(await commitsOf(source), [
      { message: 'Fix', branch: 'main', tags: [] }, { message: 'Fix', branch: 'main', tags: [] },
      { branch: 'main', tags: [] }, { branch: 'main', tags: [] },
    ])
  })

  test('an added ID gives way to one an author wrote, and a copy still finds that commit', async () => {
    const source = graph('commit msg:"a"', 'branch b', 'commit id:"1"', 'checkout main', 'cherry-pick id:"1"', 'commit')
    assert.deepEqual(await drawnLines(source), [
      `commit msg:"a" id:'1_'`, 'branch b', 'commit id:"1"', 'checkout main', `cherry-pick id:"1" tag:'copy'`,
      `commit id:'4'`,
    ])
    const { layouts, picture } = value(await compile(source))
    assert.equal(picture.data.commits[2].copies, '1')
    assert.deepEqual(texts(layouts.wide.picture), ['main', 'b', 'a', '1', 'Copy of 1'])
  })

  test('a merge and a copy never say what Mermaid makes up', async () => {
    const source = graph(
      'commit id:"A"', 'branch b', 'commit id:"M" msg:"Card form"', 'commit id:" "', 'checkout main', 'merge b',
      'branch c', 'commit id:"C"', 'cherry-pick id:" " tag:""', 'cherry-pick id:"M" tag:"Kept"',
    )
    const { data, source: drawn } = await pictureOf(source)
    assert.deepEqual(data.commits.slice(3), [
      { branch: 'main', tags: [], merges: 'b', parents: [0, 2] },
      { id: 'C', branch: 'c', tags: [] },
      { branch: 'c', tags: [], copies: 'Commit 3', parents: [4, 2] },
      { branch: 'c', tags: ['Kept'], copies: 'M', parents: [5, 1] },
    ])
    assert.equal(drawn, source)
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
      assert.deepEqual(texts(layouts.wide.picture), ['main', 'b', words, 'Copy of ' + words, 'M'])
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
      ['main', 'b', 'A', 'Copy of Commit 2'], ['A, on main', 'Commit 2, on b', 'Commit 2 copied to main'],
    ],
    [
      'a blank tag on a copy stays blank',
      ['commit id:"A"', 'branch b', 'commit id:"B"', 'checkout main', 'cherry-pick id:"B" tag:" "'],
      ['main', 'b', 'A', 'B'], ['A, on main', 'B, on b', 'B copied to main'],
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
    assert.equal(texts(layouts.compact.picture).filter((words) => words === message).length, 100)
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

  test('a commit can have 1000 tags and no more', async () => {
    const tagged = (count) => compile(graph('commit' + ' tag:"v"'.repeat(count)))
    value(await tagged(3))
    const { diagnostics } = await tagged(1001)
    assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]),
      [['E_LIMIT', 'A diagram can have up to 1000 tags on a commit.']])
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
  assert.equal(list, '<ol><li>a1: Fix &lt;totals&gt;, on main</li><li>Commit 2, on b, tagged x and y, undone</li>' +
    '<li>c, on main</li><li>M: b merged into main</li></ol>')
  const spoken = /<desc[^>]*>(.*?)<\/desc>/s.exec(value(renderSvg(value(await compile(source)), { layout: 'wide' })))[1]
  assert.match(spoken, /a1: Fix &lt;totals&gt;, on main\. Commit 2, on b, tagged x and y, undone\. c, on main\. M: b merged into main\./)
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
  assert.deepEqual(texts(layouts.compact.picture), ['main', 'A', 'B', 'Fix the totals'])
  assert.deepEqual(picture.data.commits.map(({ tags }) => tags), [['B'], []])
})

test('a drawing whose tags aren’t the ones in the data is refused, not drawn with the wrong words', async () => {
  const view = structuredClone(value(parse(graph('commit id:"A" tag:"One"', 'commit id:"B" tag:"Two"'))))
  view.picture.data.commits[0].tags = []
  const { ok, diagnostics } = await prepare(view)
  assert.deepEqual([ok, diagnostics?.[0].message], [false, 'Relay couldn’t draw this Git graph.'])
})

test('a level label is centered under its commit, whatever its ID says', async () => {
  const source = '%%{init: {"gitGraph": {"rotateCommitLabel": false}}}%%\n' + graph('commit id:"rotate(WWWW"')
  const { svg } = value(await compile(source)).layouts.wide.picture
  const [, center] = /<circle cx="([^"]*)"/.exec(svg)
  const [, x, width] = /<rect x="([^"]*)" [^>]*width="([^"]*)"[^>]*fill="@paper"/.exec(svg)
  assert.ok(Math.abs(Number(x) + Number(width) / 2 - Number(center)) < 0.02)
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

test('tags end below a commit of the branch above that has no label', async () => {
  const tags = [1, 2, 3, 4, 5].map((i) => ` tag:"${i}"`).join('')
  const source = '%%{init: {"gitGraph": {"parallelCommits": true}}}%%\n' +
    graph('commit', 'branch dev', 'commit' + tags, 'checkout main', 'commit')
  const { layouts } = value(await compile(source))
  const { svg } = layouts.wide.picture
  const tops = [...svg.matchAll(/<polygon points="([^"]*)"/g)]
    .map(([, points]) => Math.min(...points.split(' ').map((point) => Number(point.split(',')[1]))))
  const [main] = [...svg.matchAll(/<circle cx="[^"]*" cy="([^"]*)" r="8"/g)].map(([, y]) => Number(y)).sort((a, b) => a - b)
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
