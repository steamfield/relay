/** The way back from a system to the task a reader left, by the button and by the browser's Back and Forward. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document as read } from './fixtures.mjs'
import { article, follow, mount, open, reader, settled, system, task, topOf } from './gantt-page.mjs'

const example = read('Examples/plan')
const fences = example.match(/^```mermaid\n[\s\S]*?^```$/gm)
const short = await article(example)
/** The shop first, so a diagram that got higher or lower moves the plan. */
const shopAbove = await article([fences[1], fences[2], fences[0]].join('\n\n'))
/** The plan is a diagram inside the shop, so one explorer has both. */
const inside = await article(`
\`\`\`mermaid
flowchart LR
  payments[Payments] --> bank[Card provider]
  work[Planned work] --> payments
  %%@relay 1
  %%@view shop "Online shop"
\`\`\`
\`\`\`mermaid
flowchart LR
  charge[Charge card] --> retries[Retries]
  %%@relay 1
  %%@view shop.payments
\`\`\`
${fences[0].replace('%%@view plan', '%%@view shop.work')}
`)
/** Each diagram is mounted on its own, so a test can build one again as a reader does after an edit. */
const apart = async (markdown, instanceId) =>
  `<section>${(await article(markdown, { instanceId })).replace(/(?<=<\/section>)(?=<p class="room">)/, '</main><main>')}</section>`

const row = 'Move to the new card provider, changes Payments and Card provider'
const button = (page, name = 'Checkout rebuild') => page.getByRole('button', { name: 'Return to ' + name, exact: true })
const explore = (page, name) => page.getByRole('button', { name: 'Explore ' + name, exact: true }).click()

/** Scrolls until something is `top` px below the edge of the window. A test's clicks then scroll nothing. */
const putAt = (locator, top) => locator.evaluate((element, top) => {
  scrollBy({ top: element.getBoundingClientRect().top - top, behavior: 'instant' })
}, top)
const face = (page, id = 'provider') => task(page, id).locator('.face')

/** Follows a task from a given height in the window, and waits for the line above the shop. */
async function jump(page, { id = 'provider', top = 200, name } = {}) {
  await putAt(face(page, id), top)
  await follow(page, id)
  await button(page, name).first().waitFor()
}

/** Goes through history as the browser's own buttons do, and waits until the page has dealt with it. */
const travel = (page, by) => page.evaluate(async (by) => {
  await new Promise((done, fail) => {
    addEventListener('popstate', done, { once: true })
    setTimeout(() => fail(new Error('history has no entry there')), 5000)
    history.go(by)
  })
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
}, by)
const back = (page) => travel(page, -1)
const forward = (page) => travel(page, 1)

const ways = {
  'the button': async (page, name) => {
    await button(page, name).click()
    await page.waitForFunction(() => document.activeElement.hasAttribute('data-task'))
  },
  'the browser’s Back': (page) => back(page),
}

/** Whether the reader is in the shop because of this task. */
const visiting = (page, name) => page.getByRole('status').filter({ hasText: name }).isVisible()
const provider = 'Move to the new card provider'
const retries = 'Retry failed charges'

/** Leaves the scroll to the page, as many routers do. Otherwise the browser puts back a scroll of its own. */
const manual = (page) => page.evaluate(() => { history.scrollRestoration = 'manual' })
/** What a reader notices when the page moves under them. */
const place = async (page) => {
  const { focus, scroll, views } = await reader(page)
  return { focus, scroll, views }
}

for (const [way, go] of Object.entries(ways))
  test(`${way} returns to the task, at its old height and with a ring to see`, async (t) => {
    const page = await open(t, short)
    await jump(page, { top: 130 })
    await go(page)
    const { focus, task: id, ring } = await reader(page)
    assert.deepEqual({ focus, id, ring }, { focus: row, id: 'provider', ring: true })
    assert.equal(await topOf(face(page)), 130)
    assert.equal(await button(page).count(), 0)
  })

for (const [way, go] of Object.entries(ways))
  test(`${way} finds the same height after Payments was opened above the plan`, async (t) => {
    const page = await open(t, shopAbove)
    await jump(page, { top: 130 })
    const height = () => system(page, 'Online shop').evaluate((root) => root.offsetHeight)
    const before = await height()
    await explore(page, 'Payments')
    assert.notEqual(await height(), before)
    await go(page)
    assert.equal((await reader(page)).task, 'provider')
    assert.equal(await topOf(face(page)), 130)
  })

test('Enter on a task, then Back, gives the row the focus where it was', async (t) => {
  const page = await open(t, short)
  const link = page.getByRole('link', { name: row, exact: true })
  await link.focus()
  await putAt(link, 170)
  await page.keyboard.press('Enter')
  await button(page).waitFor()
  await back(page)
  assert.equal((await reader(page)).focus, row)
  assert.equal(await topOf(link), 170)
})

for (const [way, go] of Object.entries(ways))
  test(`${way} returns to the link in the text version when the reader left from there`, async (t) => {
    const page = await open(t, short)
    const link = page.getByRole('listitem').getByRole('link', { name: 'Changes Payments and Card provider' })
    await putAt(link, 210)
    await link.click()
    await button(page).waitFor()
    await go(page)
    assert.equal(await link.evaluate((element) => element === document.activeElement), true)
    assert.equal(await topOf(link), 210)
  })

test('a site that scrolls smoothly has the task in place at once', async (t) => {
  const page = await open(t, short, { reducedMotion: 'no-preference' })
  await page.addStyleTag({ content: 'html { scroll-behavior: smooth }' })
  await manual(page)
  await jump(page, { top: 130 })
  await settled(page)
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await back(page)
  assert.equal(await topOf(face(page)), 130)
  await settled(page)
  assert.equal(await topOf(face(page)), 130)
})

test('the focus itself doesn’t scroll the page on the way back', async (t) => {
  const page = await open(t, short)
  await manual(page)
  await jump(page, { top: 130 })
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  assert.ok(await topOf(face(page)) < -100)
  // Scrolling to the old height hides this from the end result, so ask the browser's own `focus` what it moved.
  await page.evaluate(() => {
    window.moved = []
    for (const { prototype } of [HTMLElement, SVGElement]) {
      const focus = prototype.focus
      prototype.focus = function (...options) {
        const before = scrollY
        focus.apply(this, options)
        if (this.hasAttribute('data-task')) moved.push(scrollY - before)
      }
    }
  })
  await back(page)
  assert.equal(await topOf(face(page)), 130)
  assert.deepEqual([...new Set(await page.evaluate(() => moved))], [0])
})

test('a jump adds one entry, and Forward arrives again without another', async (t) => {
  const page = await open(t, short)
  const { entries } = await reader(page)
  await jump(page)
  assert.equal((await reader(page)).entries, entries + 1)
  await ways['the button'](page)
  await forward(page)
  assert.equal(await visiting(page, provider), true)
  assert.notEqual((await reader(page)).task, 'provider')
  await back(page)
  assert.equal((await reader(page)).task, 'provider')
  assert.equal((await reader(page)).entries, entries + 1)
})

test('a jump after going back takes the place of the one ahead', async (t) => {
  const page = await open(t, short)
  await jump(page)
  const { entries } = await reader(page)
  await back(page)
  await jump(page, { id: 'retries' })
  assert.equal((await reader(page)).entries, entries)
  await back(page)
  assert.equal((await reader(page)).task, 'retries')
  await forward(page)
  assert.equal(await visiting(page, retries), true)
})

test('a jump keeps the address and what a router stored', async (t) => {
  const page = await open(t, short)
  const stored = { key: 'inbox', scroll: { x: 0, y: 40 } }
  await page.evaluate((stored) => history.replaceState(stored, '', '/?page=2#plans'), stored)
  const kept = () => page.evaluate(() => {
    const { relay, ...rest } = history.state
    return { rest, address: location.href }
  })
  const same = { rest: stored, address: 'https://relay.test/?page=2#plans' }
  await jump(page)
  assert.deepEqual(await kept(), same)
  await back(page)
  assert.deepEqual(await kept(), same)
  assert.equal((await reader(page)).task, 'provider')
})

test('a router that stores something other than an object keeps its history, and the button still returns', async (t) => {
  const page = await open(t, short)
  await page.evaluate(() => history.replaceState('inbox', ''))
  const { entries } = await reader(page)
  await jump(page, { top: 130 })
  await ways['the button'](page)
  const now = await reader(page)
  assert.deepEqual([now.entries, now.state, now.task], [entries, 'inbox', 'provider'])
  assert.equal(await topOf(face(page)), 130)
})

test('a host that turns history off gets no entry, and the button still returns', async (t) => {
  const page = await open(t, short.replace('<main>', '<main data-relay-history="off">'))
  const { entries } = await reader(page)
  await jump(page, { top: 130 })
  await ways['the button'](page)
  const now = await reader(page)
  assert.deepEqual([now.entries, now.state, now.task], [entries, null, 'provider'])
  assert.equal(await topOf(face(page)), 130)
})

test('after two jumps, Back goes to the second task and then the first, and Forward arrives at each', async (t) => {
  const page = await open(t, short)
  await jump(page)
  await jump(page, { id: 'retries', top: 150 })
  await back(page)
  assert.equal((await reader(page)).task, 'retries')
  assert.equal(await topOf(face(page, 'retries')), 150)
  assert.equal(await button(page).count(), 0)
  await back(page)
  assert.equal((await reader(page)).task, 'provider')
  await forward(page)
  assert.equal(await visiting(page, provider), true)
  await forward(page)
  assert.equal(await visiting(page, retries), true)
  assert.equal(await button(page).count(), 1)
})

// The router's entry is on top of the one of the jump. Leaving it isn't going back to the task yet.
for (const [kind, copies] of [['a copy of the state it found', true], ['a state of its own', false]])
  test(`Back from an entry a router pushed with ${kind} stays in the shop, and the next one returns`, async (t) => {
    const page = await open(t, short)
    await manual(page)
    await jump(page)
    await page.evaluate((copies) => history.pushState({ ...(copies && history.state), tab: 'map' }, ''), copies)
    const before = await place(page)
    await back(page)
    assert.deepEqual(await place(page), before)
    assert.equal(await visiting(page, provider), true)
    await back(page)
    assert.equal((await reader(page)).task, 'provider')
  })

for (const [kind, copies] of [['a copy of the state it found', true], ['a state of its own', false]])
  test(`the button returns from an entry a router pushed with ${kind}`, async (t) => {
    const page = await open(t, short)
    await jump(page, { top: 130 })
    await page.evaluate((copies) => history.pushState({ ...(copies && history.state), tab: 'map' }, ''), copies)
    await ways['the button'](page)
    assert.equal((await reader(page)).task, 'provider')
    assert.equal(await topOf(face(page)), 130)
    // Only an entry of ours is worth going back over.
    if (!copies) assert.deepEqual((await reader(page)).state, { tab: 'map' })
  })

test('after a router replaced the entry of a jump, the button leaves history alone and Back still returns', async (t) => {
  const page = await open(t, short)
  await jump(page)
  await page.evaluate(() => history.replaceState({ tab: 'map' }, ''))
  await ways['the button'](page)
  assert.deepEqual((await reader(page)).state, { tab: 'map' })
  await page.evaluate(() => document.activeElement.blur())
  await back(page)
  assert.equal((await reader(page)).task, 'provider')
})

test('a jump from an entry a router pushed during a visit returns to its own task first', async (t) => {
  const page = await open(t, short)
  await manual(page)
  await jump(page)
  await page.evaluate(() => history.pushState({ tab: 'map' }, ''))
  await jump(page, { id: 'retries' })
  await back(page)
  const { task: id, state } = await reader(page)
  assert.deepEqual([id, state.tab], ['retries', 'map'])
  const before = await place(page)
  await back(page)
  assert.deepEqual(await place(page), before)
  await back(page)
  assert.equal((await reader(page)).task, 'provider')
})

for (const [kind, state] of [
  ['nothing', null],
  ['a string', 'inbox'],
  ['a word for `relay`', { relay: 'fast' }],
  ['a `relay` of someone else', { relay: { page: 'other', visit: 0 } }],
])
  test(`going back to an entry of the site that holds ${kind} ends the visit and moves nothing`, async (t) => {
    const page = await open(t, short)
    await manual(page)
    await page.evaluate((state) => {
      history.replaceState(state, '')
      history.pushState({ tab: 'plans' }, '')
    }, state)
    await jump(page)
    await page.evaluate(() => document.activeElement.blur())
    const { scroll, views } = await reader(page)
    await travel(page, -2)
    const now = await reader(page)
    assert.deepEqual([now.focus, now.views, now.state], ['', views, state])
    assert.equal(await button(page).count(), 0)
    // The line above the shop is gone, and the browser may keep what is under it in place.
    assert.ok(Math.abs(now.scroll - scroll) < 200, `${scroll} became ${now.scroll}`)
  })

test('after a reload, Back and Forward move nothing, and a new jump has its own way back', async (t) => {
  const page = await open(t, short)
  await manual(page)
  await jump(page)
  await page.reload()
  await mount(page)
  const before = await place(page)
  await back(page)
  assert.deepEqual(await place(page), before)
  await forward(page)
  assert.deepEqual(await place(page), before)
  assert.equal(await button(page).count(), 0)

  await jump(page, { id: 'retries' })
  await back(page)
  assert.equal((await reader(page)).task, 'retries')
  const returned = await place(page)
  await back(page)
  assert.deepEqual(await place(page), returned)
})

test('Back after the article was destroyed moves nothing', async (t) => {
  const page = await open(t, short)
  await manual(page)
  await jump(page)
  await page.evaluate(() => {
    articles[0].destroy()
    document.activeElement.blur()
  })
  const before = await place(page)
  await back(page)
  assert.deepEqual(await place(page), before)
})

for (const [way, go] of Object.entries(ways))
  test(`on a phone, ${way} opens the section of the task when the reader closed it`, async (t) => {
    const page = await open(t, await article(read('Examples/plan-long')), { column: 328 })
    await jump(page, { top: 220, name: 'A new shop' })
    const section = page.locator('details').filter({ has: page.locator('[data-node="provider"]') })
    await section.locator('summary').click()
    assert.equal(await section.evaluate((element) => element.open), false)
    await go(page, 'A new shop')
    assert.equal(await section.evaluate((element) => element.open), true)
    assert.equal((await reader(page)).focus, row)
    assert.equal(await topOf(face(page)), 220)
  })

/** The host and the task of what has the focus. */
const whose = (page) => page.evaluate(() => {
  const active = document.activeElement
  const hosts = [...document.querySelectorAll('.host')]
  return [hosts.findIndex((host) => host.contains(active)), active.getAttribute('data-task')]
})
const twoHosts = async () => {
  const [first, second] = [await apart(example, 'one'), await apart(example, 'two')]
  return { html: `<div class="host">${first}</div><div class="host">${second}</div>`, second }
}

test('with one plan in two hosts, each return goes to the host the reader left', async (t) => {
  const page = await open(t, (await twoHosts()).html)
  const host = (i) => page.locator('.host').nth(i)
  await jump(host(1))
  await jump(host(0), { id: 'retries' })
  await back(page)
  assert.deepEqual(await whose(page), [0, 'retries'])
  await back(page)
  assert.deepEqual(await whose(page), [1, 'provider'])
  await forward(page)
  assert.deepEqual([await button(host(0)).count(), await button(host(1)).count()], [0, 1])
})

/** Builds the diagram in one `main` again, as an edit in a reader does. */
const rebuild = (page, index, html) => page.evaluate(({ index, html }) => {
  const host = document.querySelectorAll('main')[index]
  articles[index].destroy()
  host.innerHTML = html
  articles[index] = relay.mountArticle(host).value
}, { index, html })
const planOnly = (html) => html.match(/<main>([\s\S]*?)<\/main>/)[1]

test('a plan that was built again during the visit gets the reader back, in its own host', async (t) => {
  const { html, second } = await twoHosts()
  const page = await open(t, html)
  await jump(page.locator('.host').nth(1), { top: 130 })
  await rebuild(page, 2, planOnly(second))
  await back(page)
  assert.deepEqual(await whose(page), [1, 'provider'])
  assert.equal(await topOf(face(page.locator('.host').nth(1))), 130)
})

test('a plan that lost the task during the visit ends it and moves nothing', async (t) => {
  const page = await open(t, await apart(example, 'one'))
  const without = example.replace(/^.*%%@changes provider.*\n/m, '')
    .replace(/^.*:active, crit, provider.*\n/m, '').replace('after provider', '2027-01-25')
  await manual(page)
  await jump(page)
  await rebuild(page, 0, planOnly(await apart(without, 'new')))
  await page.evaluate(() => document.activeElement.blur())
  await back(page)
  assert.equal((await reader(page)).focus, '')
  assert.equal(await button(page).count(), 0)
})

test('an entry whose visit is gone still counts, so the next Back isn’t taken for a Forward', async (t) => {
  const page = await open(t, (await twoHosts()).html)
  const host = (i) => page.locator('.host').nth(i)
  await manual(page)
  await jump(host(0))
  await jump(host(1), { id: 'retries' })
  await travel(page, -2)
  assert.deepEqual(await whose(page), [0, 'provider'])
  await page.evaluate(() => {
    articles[2].destroy()
    articles[3].destroy()
    document.activeElement.blur()
  })
  await travel(page, 2)
  await back(page)
  assert.equal((await reader(page)).focus, '')
  assert.equal(await button(page).count(), 0)
})

test('a plan that shows the diagram inside another task goes back to its own view first', async (t) => {
  const cut = '```mermaid\nflowchart LR\n  old[Old provider] --> new[New provider]\n  %%@relay 1\n  %%@view plan.cut\n```'
  const page = await open(t, await article([fences[0], cut, fences[1], fences[2]].join('\n')))
  await jump(page, { top: 130 })
  await explore(page, 'Cut over')
  assert.deepEqual((await reader(page)).views, ['plan.cut', 'shop'])
  await back(page)
  const { views, task: id } = await reader(page)
  assert.deepEqual([views, id], [['plan', 'shop'], 'provider'])
  assert.equal(await topOf(face(page)), 130)
})

for (const [way, go] of Object.entries(ways))
  test(`a plan inside the shop is there again after ${way}, also from inside Payments`, async (t) => {
    const page = await open(t, inside)
    await explore(page, 'Planned work')
    await jump(page, { top: 130, name: 'Planned work' })
    assert.deepEqual((await reader(page)).views, ['shop'])
    await explore(page, 'Payments')
    assert.deepEqual((await reader(page)).views, ['shop.payments'])
    await go(page, 'Planned work')
    const { views, focus } = await reader(page)
    assert.deepEqual([views, focus], [['shop.work'], row])
    assert.equal(await button(page, 'Planned work').count(), 0)
    assert.equal(await topOf(face(page)), 130)
  })

/** What the browser itself says listens to history and to the reader coming back to the tab. */
async function listeners(page) {
  const session = await page.context().newCDPSession(page)
  const found = []
  for (const expression of ['window', 'document']) {
    const { result } = await session.send('Runtime.evaluate', { expression })
    const { listeners } = await session.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
    found.push(...listeners.map(({ type }) => type).filter((type) => /^(popstate|visibilitychange)$/.test(type)))
  }
  await session.detach()
  return found.sort()
}

test('two plans listen to history once, and the last one to go stops it', async (t) => {
  const page = await open(t, (await twoHosts()).html)
  const history = async () => (await listeners(page)).filter((type) => type === 'popstate').length
  assert.equal(await history(), 1)
  await page.evaluate(() => articles[0].destroy())
  assert.equal(await history(), 1)
  await page.evaluate(() => articles[2].destroy())
  assert.equal(await history(), 0)
})

test('destroying the article during a visit leaves the page as it was published', async (t) => {
  // A third diagram isn't on the page, so one task has its link taken off.
  const page = await open(t, await article(`${example}
\`\`\`mermaid
flowchart LR
  writer[Email writer] --> sender[Email sender]
  %%@relay 1
  %%@view mail "Email"
\`\`\`
`.replace('  %%@changes retries shop.payments', '  %%@changes retries mail.sender')), { mount: false })
  await system(page, 'Email').evaluate((root) => root.remove())
  await page.evaluate(() => { window.published = document.querySelector('main').cloneNode(true) })
  assert.deepEqual(await listeners(page), [])
  await mount(page)
  await jump(page)
  const changed = await page.evaluate(() => ({
    rows: document.querySelectorAll('.relay-row').length,
    today: document.querySelectorAll('[data-today] text').length,
    linked: document.querySelectorAll('a[data-task="retries"][href]').length,
  }))
  assert.ok(changed.rows > 0 && changed.today > 0)
  assert.equal(changed.linked, 0)
  assert.deepEqual(await listeners(page), ['popstate', 'visibilitychange'])
  await page.evaluate(() => articles[0].destroy())
  assert.equal(await page.evaluate(() => document.querySelector('main').isEqualNode(published)), true)
  assert.deepEqual(await listeners(page), [])
})
