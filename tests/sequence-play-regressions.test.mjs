/** A conversation from its Mermaid source to the page, with nothing placed by hand. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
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
