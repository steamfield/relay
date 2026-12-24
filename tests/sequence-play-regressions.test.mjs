/** A conversation from its Mermaid source to the page, with nothing placed by hand. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'
import { source } from './sequence-play-fixtures.mjs'
import { button, figure, open } from './sequence-page.mjs'

const drawn = async (text) => figure(value(await compile(text)))
const map = (page) => page.locator('.relay-map:visible')

for (const width of [1120, 360]) {
  test('checkout plays from its source at ' + width + ' px', async (t) => {
    const page = await open(t, { html: await drawn(source), width, clock: true })
    assert.match(await map(page).textContent(), /Or Declined(?! · not this time)/)
    await button(page, 'Play from start').click()
    await page.clock.runFor(1600)
    const waiting = map(page).getByText(/^\s*Waiting/)
    assert.ok(await waiting.first().isVisible())
    assert.ok(await map(page).getByText(/For the bank’s answer/).first().isVisible())
    await button(page, 'Next step').click()
    await page.clock.runFor(1600)
    const words = await map(page).textContent()
    assert.match(words, /Done/)
    assert.match(words, /Or Declined · not this time/)
  })
}

test('messages that travel together count as messages before Play and as one step during it', async (t) => {
  const together = await drawn(`sequenceDiagram
%%@relay 1
A->>B: Order
par Email
  B->>C: Receipt
and Pack
  B->>D: Pack it
end`)
  const page = await open(t, { html: together })
  const position = page.locator('.relay-position')
  assert.equal(await position.innerText(), '3 messages')
  await page.evaluate(() => player.select('message-2'))
  assert.match(await position.innerText(), / 2 of 2$/)
  assert.ok(await page.getByRole('heading', { name: 'B to C: Receipt. B to D: Pack it.' }).isVisible())
})

test('forced colors keep skipped marks and future states legible in gray during playback', async (t) => {
  const html = await drawn(source.replace('%%@relay 1', '%%@relay 1\n  autonumber'))
  const page = await open(t, { html })
  await page.emulateMedia({ forcedColors: 'active' })
  await page.evaluate(() => player.seek(1000))
  const colors = await map(page).locator('svg[data-layout]:visible').evaluate((svg) => {
    const text = [...svg.querySelectorAll('text')]
    const heading = text.find((node) => node.textContent.startsWith('Or Declined'))
    const message = text.find((node) => node.textContent.endsWith('Declined'))
    const done = text.find((node) => node.textContent === 'Done')
    const head = svg.querySelector('[data-terminal="bank>payments#2"] path')
    const outline = svg.querySelector('rect[rx="7"][y="458"]')
    const gray = document.createElement('span')
    gray.style.color = 'GrayText'
    document.body.append(gray)
    return {
      expected: getComputedStyle(gray).color,
      fills: [heading, ...heading.children, message, message.firstElementChild, done, head]
        .map((node) => getComputedStyle(node).fill),
      stroke: getComputedStyle(outline).stroke,
    }
  })
  assert.deepEqual([...new Set([...colors.fills, colors.stroke])], [colors.expected])
})

for (const width of [360, 900]) {
  test('deliveries and state changes keep checkout in place at ' + width + ' px', async (t) => {
    const page = await open(t, { html: await drawn(source), width })
    const tops = await map(page).evaluate((area, phone) => {
      const top = () => area.querySelector('svg[data-layout]').getBoundingClientRect().top
      const positions = phone ? [] : [top()]
      for (const time of [0, 700, 1400, 3200, 4600]) {
        player.seek(time)
        positions.push(top())
      }
      return positions
    }, width === 360)
    assert.equal(new Set(tops).size, 1, tops.join(', '))
  })
}

const relay = Array.from({ length: 11 }, (_, i) => 'P' + i + '->>P' + (i + 1) + ': Send ' + i).join('\n')

test('a phone follows the packet and both lifelines without scrolling the page', async (t) => {
  const html = await drawn('sequenceDiagram\n%%@relay 1\n' + relay)
  const page = await open(t, { html, width: 360 })
  await page.addStyleTag({ content: 'body { padding-block: 450px }' })
  const visible = await map(page).evaluate((area) => {
    const { left, right } = area.getBoundingClientRect()
    const inside = (element) => {
      const box = element.getBoundingClientRect()
      return box.left >= left && box.right <= right
    }
    return Array.from({ length: 11 }, (_, i) => {
      player.seek(i * 1800 + 350)
      const names = area.querySelectorAll('[data-pin]')
      return inside(area.querySelector('[data-packet]')) && inside(names[i]) && inside(names[i + 1])
        && scrollY === 0 && scrollX === 0
    })
  })
  assert.deepEqual(visible, Array(11).fill(true))
})

test('a phone keeps the sender and label of a long reply together', async (t) => {
  const html = await drawn('sequenceDiagram\n%%@relay 1\n' + relay + '\nP11-->>P0: All clear')
  const page = await open(t, { html, width: 360, reducedMotion: 'reduce' })
  await page.evaluate(() => player.select('message-12'))
  const area = await map(page).boundingBox()
  for (const item of [map(page).locator('[data-pin=P11]'), map(page).getByText('All clear', { exact: true })]) {
    const box = await item.boundingBox()
    assert.ok(box.x >= area.x && box.x + box.width <= area.x + area.width, String(item))
  }
})

test('a phone respects a reader’s scroll until the next step', async (t) => {
  const html = await drawn(`sequenceDiagram
%%@relay 1
%%@step pass "Pass along"
P0->>P1: Send
P1->>P2: Send
P2->>P3: Send
P3->>P4: Send
P4->>P5: Send
%%@step finish "Finish"
P5->>P6: Finish`)
  const page = await open(t, { html, width: 360 })
  const positions = await map(page).evaluate((area) => {
    player.seek(0)
    player.seek(700)
    const visible = area.scrollLeft
    area.scrollLeft = 50
    player.seek(3000)
    const during = area.scrollLeft
    player.select('finish')
    return [visible, during, area.scrollLeft]
  })
  assert.equal(positions[0], 0)
  assert.equal(positions[1], 50)
  assert.ok(positions[2] > 300)
})

test('a phone hatches the pinned name of someone else’s part, also while it waits', async (t) => {
  const waits = source.replace('%%@relay 1', '%%@relay 1\n%%@kind bank external\n%%@kind payments external')
  const page = await open(t, { html: await drawn(waits), width: 360, reducedMotion: 'reduce' })
  await page.evaluate(() => player.select('charge'))
  const cells = await map(page).locator('[data-pin]').evaluateAll((names) =>
    names.map((name) => [name.dataset.pin, name.dataset.state, getComputedStyle(name).backgroundImage !== 'none']))
  assert.deepEqual(cells, [['checkout', 'idle', false], ['payments', 'waiting', true], ['bank', 'idle', true]])
})

for (const [name, message, axis] of [['another', 'A/|-B: Answer', 'x'], ['oneself', 'A/|-A: Answer', 'y']])
  test('a message to ' + name + ' with its arrow at the start travels towards that arrow', async (t) => {
    const page = await open(t, { html: await drawn('sequenceDiagram\n%%@relay 1\n' + message) })
    const places = await page.evaluate((axis) => [100, 600].map((at) => {
      player.seek(at)
      return document.querySelector('[data-packet]').getBoundingClientRect()[axis]
    }), axis)
    assert.ok(places[1] < places[0], places.join(', '))
    if (name === 'oneself') return
    assert.ok(await page.getByRole('heading', { name: 'B to A: Answer' }).isVisible())
    assert.match(await page.locator('.relay-transcript').textContent(), /B → A · Answer/)
  })

test('a name in the small drawing shows that its participant waits', async (t) => {
  const page = await open(t, { html: await drawn(source), width: 570 })
  await page.evaluate(() => player.select('charge'))
  const states = await map(page).locator('svg[data-layout=compact] [data-node]').evaluateAll((parts) =>
    parts.map((part) => [part.dataset.node, part.dataset.state, getComputedStyle(part.querySelector('.face')).fill]))
  const [checkout, payments, bank] = states
  assert.deepEqual([checkout[1], payments[1], bank[1]], ['idle', 'waiting', 'idle'])
  assert.notEqual(payments[2], checkout[2])
  assert.equal(bank[2], checkout[2])
})

for (const width of [360, 1120]) {
  test('someone else’s participant is hatched as the legend shows at ' + width + ' px', async (t) => {
    const html = await drawn(source.replace('%%@relay 1', '%%@relay 1\n%%@kind bank external'))
    const page = await open(t, { html, width })
    const hatched = await map(page).locator('svg[data-layout]:visible [data-node]').evaluateAll((parts) => {
      const hatch = getComputedStyle(parts[0]).getPropertyValue('--relay-hatch')
      const probe = document.createElement('span')
      probe.style.color = hatch
      document.body.append(probe)
      const color = getComputedStyle(probe).color
      return parts
        .filter((part) => [...part.querySelectorAll('path')].some((line) => getComputedStyle(line).stroke === color))
        .map((part) => part.dataset.node)
    })
    assert.deepEqual(hatched, ['bank'])
  })
}

for (const names of [['bank'], ['bank', 'mail', 'log']]) {
  test(`on a phone, a box around two of ${names.length + 2} participants opens during a step`, async (t) => {
    const document = `\`\`\`mermaid
sequenceDiagram
%%@relay 1
%%@view shop "Shop"
box Backend
participant api
participant store
end
${names.map((name) => 'participant ' + name).join('\n')}
%%@step save "Save it"
api->>store: Order
%%@step pay "Pay for it"
store->>bank: Charge
\`\`\`

\`\`\`mermaid
flowchart LR
queue --> worker
%%@relay 1
%%@view shop.Backend
\`\`\``
    const { roots } = value(await prepareDocument(document, { strict: true }))
    const page = await open(t, { html: roots[0].html, width: 360, reducedMotion: 'reduce' })
    await page.evaluate(() => player.select('pay'))
    assert.equal(await page.locator('[data-pin=Backend]').innerText(), 'Backend · 2 inside')
    await button(page, 'Explore Backend').click()
    await button(page, 'Back to Shop').waitFor()
  })
}

test('on a phone, boxes side by side each open from the whole of their name', async (t) => {
  const inner = (path) => '```mermaid\nflowchart LR\nqueue --> worker\n%%@relay 1\n%%@view shop.' + path + '\n```'
  const outer = '```mermaid\nsequenceDiagram\n%%@relay 1\n%%@view shop "Shop"\nbox Backend\nparticipant a\n' +
    'participant b\nend\nbox Frontend\nparticipant c\nparticipant d\nend\nparticipant e\n' +
    '%%@step go "Go"\na->>b: Go\nd->>e: Go\n```'
  const { roots } = value(await prepareDocument([outer, inner('Backend'), inner('Frontend')].join('\n\n'), { strict: true }))
  const page = await open(t, { html: roots[0].html, width: 360, reducedMotion: 'reduce' })
  await page.evaluate(() => player.select('go'))
  const back = await button(page, 'Explore Backend').boundingBox()
  const front = await button(page, 'Explore Frontend').boundingBox()
  assert.ok(back.x + back.width <= front.x, JSON.stringify([back, front]))
})
