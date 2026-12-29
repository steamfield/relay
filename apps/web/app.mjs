/** Routes between Read, Playground drafts and shared diagrams. */
import './app.css'
import { mountPlayground } from './playground/index.mjs'
import { examples } from './examples.mjs'
import { mountRead } from './read/index.mjs'
import { openFile } from './read/files.mjs'
import { mountOpening } from './opening.mjs'
import { decodeLink, destinationOf, isLink } from '@steamfield/relay/link'

const get = (id) => document.getElementById(id)
const worker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
const mode = () => document.documentElement.dataset.mode
const pages = ['read', 'playground']
const tabs = {
  read: document.querySelector('.shell nav a[href="#read"]'),
  playground: document.querySelector('.shell nav a[href="./"]'),
}
const positions = { read: 0, playground: 0 }
let page
let request
let initialized = false
let updating = false
let count = 0
// The address of the link the draft came from, until the draft is edited or replaced.
let openedLink = ''
// The link being read. Clearing or replacing it keeps an earlier link from opening late.
let openingLink = ''
const opening = mountOpening(get('opening'), get('opening-text'))
const read = mountRead({ worker, mode, beginEdit, notify })
const playground = mountPlayground(get('playground'), {
  examples,
  worker,
  changeMode,
  onDrawn: opening.finish,
  async onApply(proposed) {
    if (!request || updating) return false
    updating = true
    try {
      const ok = await read.apply(request, proposed)
      if (ok) returnToRead()
      return ok
    } finally {
      updating = false
    }
  },
  onCancel() {
    if (request && !updating) returnToRead()
  },
  // Typing after a replacement began means this edit is wanted. Asking later could
  // interrupt a keystroke and discard it.
  onChange() {
    openedLink = ''
    if (openingLink) {
      openingLink = ''
      notify('Stopped opening the link to keep this edit.')
    }
    syncAddress()
    if (request && read.cancelOpen())
      notify('Stopped opening the other document to keep this edit. Apply or cancel it, then open the file again.')
  },
})

function notify(message, error = false) {
  get('notice').hidden = !message
  get('notice').toggleAttribute('data-error', error)
  get('notice-text').textContent = message
  clearNotice()
}
// The notice sticks to the top. Keep it clear of anything the page scrolls to.
function clearNotice() {
  document.documentElement.style.scrollPaddingTop = get('notice').offsetHeight + 'px'
}
get('dismiss').onclick = () => notify('')
window.addEventListener('resize', clearNotice)

// Playground is the page itself, so only a link to a diagram or Read adds to its address.
const plain = () => location.pathname + location.search
const address = (name) => (name === 'read' ? '#read' : openedLink || plain())
const current = () => location.hash || plain()
function syncAddress() {
  if (current() !== address(page)) history.replaceState(history.state, '', address(page))
}

function show(name) {
  if (page) positions[page] = window.scrollY
  page = name
  for (const key of pages) {
    get(key).hidden = page !== key
    const link = tabs[key]
    if (key === page) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  opening.show(name)
  document.title = name === 'read' ? 'Relay Read' : 'Relay Playground'
  syncAddress()
  window.scrollTo(0, positions[name])
}

function startDraft(markdown, link = '') {
  request = undefined
  initialized = true
  openedLink = link
  openingLink = ''
  show('playground')
  const { fence, view, step } = destinationOf(link)
  playground.open({ markdown, documentId: 'draft-' + ++count, fence, path: view, step })
}

async function openLink(link) {
  openingLink = link
  const decoded = await decodeLink(link)
  if (openingLink !== link) return
  openingLink = ''
  const replace = () => decoded.ok && confirm('Discard your Playground changes and open this link?')
  // An edit being applied returns to Read when it's done, so nothing may take its place.
  if (updating || (playground.dirty() && !replace())) show(page)
  else startDraft(decoded.value ?? examples.starter, decoded.ok ? link : '')
  if (decoded.ok) return
  const [{ message, repair }] = decoded.diagnostics
  notify(message + ' ' + repair, true)
}

function beginEdit(target) {
  if (
    updating ||
    (initialized && playground.dirty() && !confirm('Discard your Playground changes and edit this diagram?'))
  )
    return
  read.cancelOpen()
  notify('')
  request = target
  initialized = true
  openedLink = openingLink = ''
  show('playground')
  playground.open(target)
}

function returnToRead() {
  playground.close()
  show('read')
  read.restore(request)
  openingLink = ''
  request = undefined
  initialized = false
}

async function open(input) {
  if (updating) return false
  if (read.dirty() && !confirm('Replace your revised document? Download a copy first to keep your changes.'))
    return false
  if (request && playground.dirty() && !confirm('Discard the diagram edit and open another document?'))
    return false
  const opened = read.open(input, () => {
    openingLink = ''
    if (request) {
      playground.close()
      request = undefined
      initialized = false
    }
    show('read')
    window.scrollTo(0, 0)
  })
  void opened.finally(opening.finish)
  return opened
}

function route() {
  openingLink = ''
  if (location.hash === '#read') {
    show('read')
    if (!read.active()) void open({ name: 'Receipt delivery.md', markdown: examples.walkthrough })
  } else {
    read.cancelOpen()
    notify('')
    if (isLink(location.hash) && location.hash !== openedLink) void openLink(location.hash)
    else if (initialized) show('playground')
    else startDraft(examples.starter)
  }
}

const titles = {
  shop: 'Shop',
  platform: 'Platform',
  rr: 'rr',
  foreman: 'Foreman',
  billing: 'Billing',
  checkout: 'Plain checkout',
  walkthrough: 'Receipt delivery',
  sequence: 'Sequence',
  state: 'State diagram · An order from start to finish',
  er: 'ER diagram · What the shop remembers',
  class: 'Class diagram · How a customer orders',
  plan: 'Gantt chart · What changes in the shop, and when',
  pie: 'Pie chart · Why customers called',
  xychart: 'XY chart · Orders a day',
  mindmap: 'Mindmap · Ways to return an order',
  timeline: 'Timeline · How the shop grew',
  gitGraph: 'Git graph · Adding gift wrapping',
  colors: 'Colors and a legend',
  inside: 'A diagram inside a part',
}
for (const [key, label] of Object.entries(titles)) get('examples').add(new Option(label, key))
get('examples').onchange = (event) => {
  const key = event.target.value
  event.target.value = ''
  if (!Object.hasOwn(examples, key) || updating) return
  if (page === 'read') {
    void open({ name: titles[key] + '.md', markdown: examples[key] })
  } else if (!playground.dirty() || confirm('Discard this draft and open another example?')) {
    read.cancelOpen()
    notify('')
    startDraft(examples[key])
  }
}

get('theme').onclick = changeMode
async function changeMode() {
  if (updating || get('theme').disabled) return
  const dark = mode() !== 'dark'
  document.documentElement.dataset.mode = dark ? 'dark' : 'light'
  get('theme').setAttribute('aria-pressed', String(dark))
  get('theme').disabled = true
  try {
    await Promise.all([playground.setMode(mode()), read.setMode()])
  } finally {
    get('theme').disabled = false
  }
}

get('open').onclick = () => get('file').click()
get('file').onchange = (event) => {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) void open(openFile(file))
}
get('file').oncancel = () => notify('Open cancelled. Your document is unchanged.')
const dialog = get('paste-dialog')
get('paste').onclick = () => dialog.showModal()
get('cancel').onclick = () => dialog.close()
dialog.querySelector('form').onsubmit = async (event) => {
  event.preventDefault()
  const markdown = get('paste-source').value
  dialog.close()
  if (!markdown.trim()) return notify('Paste some Markdown before opening a document.', true)
  if (await open({ markdown, name: 'Pasted document.md' })) get('paste-source').value = ''
}

window.addEventListener('dragover', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
  get('drop').hidden = false
})
window.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) get('drop').hidden = true
})
window.addEventListener('drop', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return
  event.preventDefault()
  get('drop').hidden = true
  if (event.dataTransfer.files.length !== 1) return notify('Drop one Markdown file at a time.', true)
  void open(openFile(event.dataTransfer.files[0]))
})
window.addEventListener('beforeunload', (event) => {
  if (read.dirty() || (initialized && playground.dirty())) {
    event.preventDefault()
    event.returnValue = true
  }
})
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return
  read.destroy()
  playground.destroy()
})
for (const [name, tab] of Object.entries(tabs)) {
  tab.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const next = address(name)
    if (next !== current()) history.pushState(null, '', next)
    route()
  })
}
window.addEventListener('hashchange', route)
route()
