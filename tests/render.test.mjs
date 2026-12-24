import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile, prepare, renderSvg, renderFigure, outcome } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeScene } from '@steamfield/relay/payload'
import { cases, document, value } from './fixtures.mjs'

test('typed public errors never fall back to a graph with a failed story', async () => {
  const graph = value(await compile(cases.checkout))
  for (const input of [null, {}, ' ', 0, false, undefined])
    assert.equal((await compile(input)).diagnostics[0].code, 'E_INPUT')
  assert.equal((await compile('flowchart LR\na --> b', {})).diagnostics[0].code, 'E_INPUT')
  assert.equal(
    (await compile(cases.checkout.replace('jobs done', 'lost done'))).diagnostics[0].code,
    'E_REFERENCE',
  )
  for (const options of [
    null,
    false,
    [],
    { theme: 'auto' },
    { layout: 'phone' },
    { step: null },
    { size: 100 },
  ])
    assert.equal(renderSvg(graph, options).diagnostics[0].code, 'E_INPUT')
  for (const options of [
    null,
    {},
    [],
    { instanceId: '" onload="' },
    { instanceId: 'a', theme: 0 },
    { instanceId: 'b', url: '' },
  ])
    assert.equal(renderFigure(graph, options).diagnostics[0].code, 'E_INPUT')
  for (const input of [null, [], {}, { version: 3 }]) {
    assert.equal((await prepare(input)).diagnostics[0].code, 'E_INPUT')
    assert.equal(renderSvg(input).diagnostics[0].code, 'E_PAYLOAD')
    assert.equal(renderFigure(input, { instanceId: 'a' }).diagnostics[0].code, 'E_PAYLOAD')
  }
  assert.equal(renderSvg(graph, { step: 'gone' }).diagnostics[0].code, 'E_REFERENCE')
  assert.equal(
    value(renderSvg(graph)),
    value(renderSvg(graph, { step: 'waiting', layout: 'wide', theme: 'light' })),
  )
})

test('same-name roots retain counts and roles in static output without leaking source into payload', async () => {
  const { roots } = value(
    compileDocument(document('Examples/shop') + '\n\n' + document('Examples/platform'), { strict: true }),
  )
  const [shop, platform] = await Promise.all(roots.map(async (root) => value(await prepare(root.views[0]))))
  assert.deepEqual(
    [shop, platform].map((view) => view.nodes.find((n) => n.id === 'orders').inside.count),
    [3, 6],
  )
  const article = value(renderFigure(shop, { instanceId: roots[0].index.views[0].figureId }))
  const payload = article.match(/data-relay-scene>(.*?)<\/script>/s)[1]
  assert.doesNotMatch(payload, /%%@|"range"|"actions"|"pathRange"|labelRange/)
  assert.deepEqual(value(decodeScene(payload)), shop)
  assert.match(value(renderSvg(platform)), /6 inside/)
  const plain = value(renderFigure(platform, { instanceId: 'catalog' }))
  assert.doesNotMatch(plain, /<script|<button|<input|role="button"/)
  const orders = value(await prepare(roots[1].views[1]))
  assert.deepEqual(
    orders.nodes.filter((n) => n.outside).map((n) => n.id),
    ['gateway', 'payments', 'db', 'events'],
  )
  assert.match(value(renderSvg(orders)), /4 inside/)
})

test('refusal, new ownership and release survive independent exports and keep the full account', async () => {
  const rr = value(await compile(cases.rr))
  const next = value(renderSvg(rr, { step: 'next' }))
  assert.match(next, /data-terminal="three&gt;mini" data-outcome="blocked"/)
  assert.match(next, /data-terminal="three&gt;linux" data-outcome="delivered"/)
  assert.match(next, /Locked by Agent 2/)
  assert.match(next, /Locked by Agent 3/)
  assert.doesNotMatch(value(renderSvg(rr, { step: 'release' })), /Locked by|data-outcome="held"/)
  assert.deepEqual(rr.transcript.find((s) => s.id === 'next').events, [
    'Agent 3 → m4-mini · Locked · Blocked',
    'Agent 3 → m1-linux · Lock · Delivered',
    'Agent 3 — running',
    'm1-linux — running',
    'm1-linux — held by Agent 3',
  ])
  const area = rr.focus.find((a) => a.steps.includes('next'))
  assert.ok(['two>mini', 'three>mini', 'three>linux'].every((key) => area.routes.includes(key)))
  assert.equal(value(outcome(rr)).step, 'busy')
})

test('hostile text is inert and an XML file has no external dependencies', async () => {
  const diagram = value(
    await compile(
      'flowchart LR\na["Books & Music"] --> b[(Cafe\u0301)]\n%%@relay 1\n%%@step x "Say \\"hello\\""',
    ),
  )
  const svg = value(renderSvg(diagram))
  assert.match(svg, />Books &amp; Music</)
  assert.match(svg, />Café</)
  assert.match(svg, /Say &quot;hello&quot;/)
  assert.doesNotMatch(svg, /script|href=|foreignObject|url\(/i)
  const markup = value(
    renderFigure({ ...diagram, summary: '</script><img src=x onerror=alert(1)>' }, { instanceId: 'alpha' }),
  )
  assert.doesNotMatch(markup, /<img/i)
  assert.match(markup, /&lt;\/script&gt;/)
  assert.match(markup, /\\u003c\/script\\u003e/)
})

test('an authored summary with its own full stop is not punctuated twice', async () => {
  const scene = value(await compile(cases.foreman))
  assert.match(scene.summary, /\.$/)
  const description = value(renderSvg(scene, { step: 'resume' })).match(/<desc[^>]*>([\s\S]*?)<\/desc>/)[1]
  assert.doesNotMatch(description, /\.\./)
})

test('names are centered when a drawing has nothing else in its boxes', async () => {
  const titles = async (source, layout) =>
    [...value(renderSvg(value(await compile(source)), { layout })).matchAll(/<text x="([\d.]+)"[^>]*font-size="15"[^>]*>/g)].map(
      ([tag, x]) => [Number(x), tag.includes('text-anchor="middle"')],
    )
  for (const layout of ['wide', 'compact']) {
    const plain = await titles(cases['plain-billing'], layout)
    assert.ok(plain.length >= 8)
    assert.ok(plain.every(([, middle]) => middle), layout)
    const story = await titles(cases.checkout, layout)
    assert.equal(story.length, 3)
    assert.ok(story.every(([, middle]) => !middle), layout)
  }
})

test('a plain drawing colors stores, fills decisions and drops the source dots a story uses', async () => {
  const draw = async (source) => value(renderSvg(value(await compile(source))))
  const fills = (svg) =>
    [...svg.split('data-legend')[0].matchAll(/class="face" fill="([^"]+)"/g)].map(([, fill]) => fill)
  const source = 'flowchart LR\na[Orders API] --> b[(Order store)]\na --> c{Paid}'
  const plain = await draw(source)
  assert.deepEqual(fills(plain), ['#ffffff', '#ffffff', '#e4ece8'])
  assert.match(plain, /class="slab"[^>]*fill="#8fdfe6"/)
  assert.doesNotMatch(plain, /<circle/)
  const story = await draw(cases.checkout)
  assert.ok(!fills(story).includes('#e4ece8'))
  assert.match(story, /<circle/)
})

test('the legend explains only the kinds of parts and lines a drawing uses', async () => {
  const words = async (source, step) =>
    [
      ...(value(renderSvg(value(await compile(source)), { step })).split('data-legend')[1] ?? '').matchAll(
        /<text[^>]*>([^<]+)</g,
      ),
    ].map(([, word]) => word)
  assert.deepEqual(await words(cases.platform), [
    'routes traffic',
    'does work',
    'keeps data',
    'background work',
    'someone else’s',
    'main path',
    'without waiting',
  ])
  assert.deepEqual(await words('flowchart LR\na[Orders API] --> b[(Order store)]\na --> c{Paid}'), [
    'does work',
    'decides',
    'keeps data',
  ])
  assert.deepEqual(await words('flowchart LR\na[API] ==> b[(Orders)]\na -.-> c[(Copy)]'), [
    'does work',
    'keeps data',
    'main path',
  ])
  // A note says something about the system and does no work in it.
  assert.deepEqual(await words('flowchart LR\na[(Orders)] -.- n@{ shape: note, label: "Kept a year" }'), ['keeps data'])
  // A dotted link from a queue to a note isn't background work either.
  assert.deepEqual(
    await words('flowchart LR\nq[Jobs] -.- n@{ shape: note, label: "Kept a week" }\n%%@relay 1\n%%@kind q queue'),
    ['background work'],
  )
  assert.deepEqual(await words(cases.shop), [])
})

test('waiting replaces the color of a part, and running or done keeps it', async () => {
  const story = value(
    await compile(
      'flowchart LR\na[API] --> q[Jobs]\nq --> d[(Orders)]\n%%@relay 1\n%%@kind q queue\n%%@step wait "Held"\n%%@state q waiting\n%%@state d running\n%%@step go "Moves"\n%%@state q done\n%%@state d waiting',
    ),
  )
  const colors = (step) =>
    Object.fromEntries(
      [
        ...value(renderSvg(story, { step }))
          .split('data-legend')[0]
          .matchAll(/data-node="(\w)"(.*?)(?=<g data-node|$)/gs),
      ].map(([, id, part]) => [id, part.match(/class="slab"[^>]* fill="([^"]+)"/)?.[1] ?? null]),
    )
  assert.deepEqual(colors('wait'), { a: null, q: null, d: '#8fdfe6' })
  assert.deepEqual(colors('go'), { a: null, q: '#ffb0d5', d: null })
})

test('a gateway, a status board and a waiting part look the same in light and dark', async () => {
  const story = value(
    await compile(
      'flowchart LR\na[Edge] --> b[API]\nd[Board] --> b\nd --> c[Bank]\n%%@relay 1\n%%@kind a gateway\n%%@kind c external\n%%@rows d b c\n%%@step one "Wait"\n%%@state a running "Up"\n%%@state b running\n%%@state c waiting "Busy"\n%%@step two "Stop"\n%%@state a failed "Down"\n%%@state b done\n%%@state c failed',
    ),
  )
  // The slab lies on the page behind the part, so it does follow the theme.
  const parts = (theme, step) =>
    Object.fromEntries(
      [
        ...value(renderSvg(story, { theme, step }))
          .split('data-legend')[0]
          .matchAll(/data-node="(\w)"(.*?)(?=<g data-node|<g fill|$)/gs),
      ].map(([, id, part]) => [id, part.replace(/<\w+ class="slab"[^>]*>/g, '')]),
    )
  const same = (step) => {
    const [light, dark] = [parts('light', step), parts('dark', step)]
    return Object.keys(light).filter((id) => light[id] === dark[id])
  }
  assert.deepEqual(same('one'), ['a', 'd', 'c'])
  assert.deepEqual(same('two'), ['a', 'd'])
})

test('the built stylesheet names a color only where a variable falls back to it', () => {
  const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
  const fallbacks = /^  --relay-[\w-]+: var\(--relay-(?:light|dark)-[\w-]+, #[0-9a-f]{6}\);$/gm
  assert.equal(css.match(fallbacks).length, 132)
  assert.deepEqual(css.replace(fallbacks, '').match(/#[0-9a-f]{3,8}\b/gi), null)
})

test('a graph whose labels cannot fit a phone still compiles, with a wider drawing to scroll', async () => {
  const fanOut = 'flowchart TB\na[Payment gateway] -->|publishes events| b[Recommendation engine]\na -->|publishes events| c[Orders API]\na -->|publishes events| d[Cache]'
  const svg = value(renderSvg(value(await compile(fanOut)), { layout: 'compact' }))
  assert.equal(svg.match(/>publishes events<\/text>/g).length, 3)
  const width = Number(svg.match(/ width="(\d+)"/)[1])
  assert.ok(width > 328 && width <= 688, String(width))
})
