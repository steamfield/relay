/** Exercise the mounted SVG with measured scenes, independent of compiler and layout. */
import {after, before, test} from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {board, pair} from './fixture.mjs'

let browser
before(async () => { browser = await chromium.launch({args: ['--allow-file-access-from-files']}) })
after(() => browser.close())

async function display(t, view) {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.goto(pathToFileURL('public/').href)
  await page.addStyleTag({path: 'public/ink.css'})
  await page.evaluate(async scene => {
    const {draw} = await import('./draw.mjs')
    window.opened = []
    window.paint = draw(document.body, scene, id => window.opened.push(id))
  }, view)
  return page
}

function box(node, x, y, w, h) {
  return {
    id: node.id, x, y, w, h, lines: [node.label], subtitle: node.subtitle ? [node.subtitle] : [],
    details: node.details.map(text => ({text, lines: [text]})), rows: [], detailY: node.subtitle ? 85 : 67
  }
}

function sceneForPair() {
  const boxes = pair.nodes.map((node, i) => box(node, 12 + 320 * i, 12, 160, 80))
  const routes = [{key: 'a>b', points: [{x: 172, y: 52}, {x: 332, y: 52}], label: {x: 252, y: 42}}]
  return {...pair, geometry: {width: 504, height: 104, boxes, routes}}
}

function dispatchScene() {
  const [client, dispatcher, ...peers] = board.nodes
  const boxes = [box(client, 12, 128, 150, 84), box(dispatcher, 258, 66, 296, 218)]
  const routes = [{key: 'a>b', points: [{x: 162, y: 170}, {x: 258, y: 170}]}]
  boxes[1].detailY = 199
  peers.forEach((peer, i) => {
    const y = 62 + i * 38
    boxes[1].rows.push({id: peer.id, lines: [peer.label], y, h: 30})
    const top = 12 + i * 120
    boxes.push(box(peer, 678, top, 240, 102))
    const start = 66 + y + 15
    const end = top + 51
    routes.push({key: 'b>' + peer.id, points: [
      {x: 554, y: start}, {x: 616, y: start}, {x: 616, y: end}, {x: 678, y: end}
    ]})
  })
  return {...board, geometry: {width: 930, height: 366, boxes, routes}}
}

test('board and worker enter and leave waiting together, preserving peer states and clearing details', async t => {
  const page = await display(t, dispatchScene())
  const snapshots = await page.evaluate(() => {
    const facts = {
      a: {state: 'running', detail: 'Supervising'}, b: {state: 'running', detail: 'Held'},
      c: {state: 'running', detail: 'Compile'}, d: {state: 'waiting', detail: 'Needs an answer'},
      e: {state: 'idle', detail: ''}
    }
    function read() {
      window.paint({facts, flights: [], outcomes: []})
      const texts = [...document.querySelectorAll('[data-node]')].map(node =>
        [...node.querySelectorAll('text')].map(text => text.textContent))
      const highlights = [...document.querySelectorAll('rect')]
        .filter(rect => getComputedStyle(rect).fill === 'rgb(244, 183, 64)')
        .map(rect => rect.parentElement.textContent)
      return {texts, highlights}
    }
    const waiting = read()
    facts.b = {state: 'running', detail: ''}
    facts.d = {state: 'done', detail: ''}
    return [waiting, read()]
  })
  const client = ['Client', 'Running', 'Supervising']
  const alpha = ['Alpha', 'Agent', 'Running', 'Compile']
  const gamma = ['Gamma', 'Agent', 'Idle']
  assert.deepEqual(snapshots, [{
    texts: [
      client, ['Dispatcher', 'Running', 'Alpha', 'Running', 'Beta processing team', 'Waiting', 'Gamma', 'Idle', 'Held'],
      alpha, ['Beta processing team', 'Agent', 'Waiting', 'Needs an answer'], gamma
    ],
    highlights: ['Beta processing teamWaiting', 'Held', 'Beta processing teamAgentWaitingNeeds an answer']
  }, {
    texts: [
      client, ['Dispatcher', 'Running', 'Alpha', 'Running', 'Beta processing team', 'Done', 'Gamma', 'Idle'],
      alpha, ['Beta processing team', 'Agent', 'Done'], gamma
    ],
    highlights: []
  }])
})

test('a later return takes over the forward route until selection moves away', async t => {
  const page = await display(t, {...sceneForPair(), story: {steps: []}})
  const positions = await page.evaluate(() => {
    const send = {key: 'a>b', from: 'a', to: 'b', label: 'Charge', tone: '', reverse: false}
    const reply = {...send, from: 'b', to: 'a', label: 'OK', reverse: true}
    function read(outcomes, flights = []) {
      window.paint({facts: {}, outcomes, flights})
      const route = document.querySelector('[data-route]')
      const head = route.querySelector('path:last-of-type').getBoundingClientRect()
      const tipSide = head.x - document.querySelector('svg').getBoundingClientRect().x < 252 ? 'left' : 'right'
      const packet = route.querySelector('[data-packet]')
      return [route.textContent, tipSide, packet && [packet.cx.baseVal.value, packet.cy.baseVal.value]]
    }
    return [
      read([send]), read([send], [{...reply, distance: 0.25, routeOffset: 0.75}]),
      read([send, reply]), read([])
    ]
  })
  assert.deepEqual(positions, [
    ['Charge', 'right', null], ['Charge', 'left', [292, 52]],
    ['Charge', 'left', null], ['Charge', 'right', null]
  ])
})

test('a plain plate opens from its empty corner and Space while markup stays text', async t => {
  const scene = sceneForPair()
  const label = 'Pay <a> & save'
  scene.nodes = [{...pair.nodes[0], label}, pair.nodes[1]]
  scene.geometry.boxes[0].lines = [label]
  const page = await display(t, scene)
  const plate = page.getByRole('button', {name: /Payments/})
  await plate.click({position: {x: 4, y: 4}})
  await plate.press('Space')
  const drawn = await page.evaluate(() => ({
    opened: window.opened, text: [...document.querySelectorAll('svg text')].map(el => el.textContent),
    links: [...document.querySelectorAll('svg a')].map(el => el.outerHTML)
  }))
  assert.deepEqual(drawn, {opened: ['b', 'b'], text: [label, 'Payments', '2 inside', 'Charge'], links: []})
})
