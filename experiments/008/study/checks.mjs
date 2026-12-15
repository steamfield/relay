/** Browser assertions on reader-visible state and all arrival boundaries. */
import assert from 'node:assert/strict'
import { scenario } from './oracle.mjs'
import { sample } from '../../004/sample.mjs'

const stepName = (id) => id[0].toUpperCase() + id.slice(1)
const expected = {
  rr: [3200, 20500, [700, 3200, 7700, 9900, 11600, 14800, 15500, 18000]],
  foreman: [7800, 14900, [700, 3900, 7100, 7800, 11600, 12300]],
  billing: [7800, 14100, [700, 1400, 3900, 7100, 7800, 11600, 12300]],
}

const readButtons = (page) => page.getByRole('button').allInnerTexts()
const target = (page, name) => page.getByRole('button', { name, exact: true })

/** Freeze only animation time, preserving actual clicks, focus and browser layout. */
export async function hold(page) {
  await page.addInitScript(() => {
    const queue = new Map()
    let id = 0,
      time = 0
    performance.now = () => time
    window.requestAnimationFrame = (callback) => {
      queue.set(++id, callback)
      return id
    }
    window.cancelAnimationFrame = (key) => queue.delete(key)
    window.advance = (duration) => {
      while (duration > 0) {
        const delta = Math.min(50, duration)
        time += delta
        duration -= delta
        for (const [key, callback] of [...queue]) if (queue.delete(key)) callback(time)
      }
      return queue.size
    }
  })
}
const advance = (page, duration) => page.evaluate((ms) => window.advance(ms), duration)

async function visibleState(page) {
  return page.evaluate(() => {
    const map = document.getElementById('map')
    const nodes = [...map.querySelectorAll('.plate')].map((el) => [
      el.id,
      {
        label: el.querySelector('h3').innerText,
        state: el.querySelector('b').innerText.toLowerCase(),
        detail: el.querySelector('span').innerText,
        lock: el.querySelector('strong')?.innerText ?? '',
        rows: [...el.querySelectorAll('div')].map((row) => [
          row.firstChild.textContent,
          row.querySelector('b').innerText.toLowerCase(),
        ]),
      },
    ])
    const routes = [...map.querySelectorAll('g')].map((group) => {
      const line = group.querySelector('path'),
        tip = group.querySelector('polygon').getCTM()
      const start = line.getPointAtLength(0),
        atom = group.querySelector('circle')
      const reversed = Math.hypot(tip.e - start.x, tip.f - start.y) < 1
      return [group.dataset.link, group.dataset.tone, reversed, atom.getAttribute('visibility') === 'visible']
    })
    return {
      caption: document.getElementById('caption').innerText,
      nodes: Object.fromEntries(nodes),
      routes,
      messages: document.getElementById('events').innerText,
      elapsed: document.querySelector('#controls span')?.innerText ?? '',
    }
  })
}

function checkState(actual, story, time, playback) {
  const { nodes, timeline, edges } = story
  const frame = sample(timeline, time)
  scenario(story.name, time, actual)
  assert.equal(actual.elapsed, playback ? (time / 1000).toFixed(2) + ' s' : '')
  const name = (id) => nodes.find((n) => n.id === id).label
  assert.equal(actual.caption.replace(/\s+/g, ' '), frame.caption)
  const wanted = Object.fromEntries(
    nodes.map((node) => {
      const { state, detail, owner } = frame.facts[node.id]
      return [
        node.id,
        {
          label: node.label,
          state,
          detail: detail ?? '',
          lock: node.resource ? (owner ? 'Held by ' + name(owner) : 'Free') : '',
          rows: node.rows.map((id) => [name(id), frame.facts[id].state]),
        },
      ]
    }),
  )
  assert.deepEqual(actual.nodes, wanted)
  const trips = [...frame.outcomes, ...frame.flights]
  assert.deepEqual(
    actual.routes,
    edges.map(({ from, to }) => {
      const key = from + '>' + to
      const trip = trips.findLast((t) => t.route === key)
      const held = frame.facts[to].owner === from
      return [
        key,
        trip?.tone === 'blocked' ? 'blocked' : held ? 'held' : trip ? 'active' : 'idle',
        !!trip?.reverse,
        frame.flights.includes(trip),
      ]
    }),
  )
  for (const t of trips) {
    assert.ok(actual.messages.includes(name(t.from) + ' → ' + name(t.to)))
    assert.ok(actual.messages.includes(t.label))
    if (t.tone === 'blocked') assert.ok(actual.messages.includes('(blocked)'))
  }
}

async function playbackTest(page, story) {
  const frames = []
  const [poster, total, arrivals] = expected[story.name]
  assert.deepEqual(
    [
      story.timeline.poster,
      story.timeline.total,
      story.timeline.steps.flatMap((s) => s.timed.map((p) => p.arrive)),
    ],
    [poster, total, arrivals],
  )
  await target(page, 'Play').click()
  await advance(page, 350)
  await target(page, 'Pause').press('Space')
  const paused = await visibleState(page)
  assert.equal(await advance(page, total), 0)
  assert.deepEqual(await visibleState(page), paused)
  checkState(paused, story, 350, true)
  await target(page, 'Continue').click()
  let t = 350
  for (const end of [...arrivals.flatMap((ms) => [ms - 1, ms]), total]) {
    await advance(page, end - t)
    const actual = await visibleState(page)
    checkState(actual, story, end, true)
    frames.push({ time: end, ...actual })
    t = end
  }
  await target(page, 'Replay').press('Enter')
  checkState(await visibleState(page), story, 0, true)
  await target(page, 'Pause').click()
  return frames
}

async function unobstructed(page) {
  const obstructions = await page.evaluate(() => {
    const svg = document.querySelector('#map svg')
    const surface = svg.getBoundingClientRect()
    const boxes = Array.from(document.querySelectorAll('.plate'), (node) => node.getBoundingClientRect())
    const collisions = []
    for (const path of svg.querySelectorAll('path')) {
      for (let d = 2; d < path.getTotalLength() - 2; d += 2) {
        const { x, y } = path.getPointAtLength(d)
        if (
          boxes.some(
            (box) =>
              box.left < surface.x + x &&
              box.right > surface.x + x &&
              box.top < surface.y + y &&
              box.bottom > surface.y + y,
          )
        ) {
          collisions.push(path.parentElement.dataset.link)
          break
        }
      }
    }
    return collisions
  })
  assert.deepEqual(obstructions, [])
}

async function selectSteps(page, story, mode, steps, width, selections) {
  const { timeline } = story
  for (const [i, step] of timeline.steps.entries()) {
    const b = target(page, steps[i])
    if (i % 2) await b.press('Enter')
    else await b.click()
    assert.equal(await b.getAttribute('aria-pressed'), 'true')
    if (mode === 'manual')
      assert.deepEqual(await readButtons(page), steps, 'Manual selection must not enable Play')
    const selected = await visibleState(page)
    checkState(selected, story, step.settle, mode === 'playback')
    assert.equal(await advance(page, timeline.total), 0)
    assert.deepEqual(await visibleState(page), selected)
    selections.push({
      width,
      step: step.id,
      at: step.settle,
      messages: selected.messages,
      routes: selected.routes,
    })
  }
  if (mode === 'playback') {
    await target(page, 'Continue').click()
    await advance(page, timeline.total)
    checkState(await visibleState(page), story, timeline.total, true)
    await target(page, 'Replay').press('Enter')
    await target(page, 'Pause').click()
  }
}

/** Observe actual presentation, resizing, keyboard and pointer actions. */
export async function verify(page, story, mode, viewport, path) {
  const { timeline } = story
  const steps = timeline.steps.map((s) => stepName(s.id))
  await page.locator('#caption:not(:empty)').waitFor()
  const actions = await readButtons(page)
  assert.deepEqual(actions, mode === 'still' ? [] : mode === 'manual' ? steps : ['Play', ...steps])
  const poster = await visibleState(page)
  checkState(poster, story, timeline.poster, mode === 'playback')
  const visible = await page.locator('main').innerText()
  const accessible = await page.locator('main').ariaSnapshot()
  const ordered = await page.locator('#sequence').innerText()
  for (const step of timeline.steps) {
    assert.ok(ordered.includes(step.caption))
    assert.ok(accessible.includes(step.caption))
  }
  if (story.name === 'billing') {
    assert.ok(accessible.includes('Already stored? · Yes → Download'))
    assert.ok(accessible.includes('Already stored? · No → Monthly statement queue'))
  }
  if (story.name === 'rr') assert.ok(accessible.includes('Your laptop'))
  await page.screenshot({ path, fullPage: true })
  const frames = mode === 'playback' ? await playbackTest(page, story) : []
  const selections = []
  for (const size of [
    viewport,
    viewport.width === 360 ? { width: 900, height: 800 } : { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size)
    const width = size.width === 360 ? 328 : 680
    await page.locator('svg[width="' + width + '"]').waitFor()
    assert.equal((await page.locator('main').boundingBox()).width, width)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await unobstructed(page)
    if (mode === 'still') {
      assert.equal(await advance(page, timeline.total), 0)
      assert.deepEqual(await visibleState(page), poster)
      continue
    }
    await selectSteps(page, story, mode, steps, width, selections)
  }
  if (mode === 'playback') {
    await target(page, 'Continue').focus()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.locator('#controls span').waitFor({ state: 'hidden' })
    assert.deepEqual(await readButtons(page), steps)
    const selected = await page.evaluate(() => [
      document.activeElement.innerText,
      document.activeElement.getAttribute('aria-current'),
    ])
    assert.deepEqual(selected, [steps[0], 'step'])
    assert.equal(await advance(page, timeline.total), 0)
  }
  return { actions, poster, visible, accessible, ordered, frames, selections }
}
