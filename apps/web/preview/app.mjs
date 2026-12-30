/** Connect one Playground draft to a file selected from the command line. */
import '../../../src/reader/styles.css'
import '../app.css'
import { mountPlayground } from '../playground/index.mjs'
import { connect } from './connection.mjs'
import { diskChange } from './document.mjs'
import './style.css'

const get = (id) => document.getElementById(id)
const main = document.querySelector('main')
const files = get('files')
const modeButton = get('theme')
const diskViewer = get('disk')
const api = connect(location.hash)
let diskUnreadable = false
let file, conflict, saving, switching, reading, pending, failedSave
const editor = mountPlayground(main, {
  worker: () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
  onSave: save,
  // `relay preview --theme` writes it on the page.
  theme: document.documentElement.dataset.theme,
  changeMode,
  onChange() {
    if (conflict && conflict.markdown === editor.text()) return accept(conflict)
    controls()
  },
})

function changeMode() {
  const dark = modeButton.ariaPressed !== 'true'
  modeButton.ariaPressed = String(dark)
  document.documentElement.dataset.mode = dark ? 'dark' : 'light'
  return editor.setMode(document.documentElement.dataset.mode)
}
modeButton.onclick = changeMode
if (matchMedia('(prefers-color-scheme: dark)').matches) changeMode()

function problem(message) {
  get('problem').hidden = !message
  get('problem').querySelector('span').textContent = message
  get('copy').hidden = !file
}

function controls() {
  files.disabled = !!(saving || switching)
  get('conflict').hidden = !conflict
  get('view-disk').disabled = diskUnreadable
  if (!conflict || diskUnreadable) diskViewer.close()
  editor.saveState(!editor.dirty() || !!(saving || switching || conflict), saving)
}

/** Hold the disk version that needs a choice, or nothing once it is settled, and show it in the viewer. */
function setConflict(disk) {
  conflict = disk
  // A lone CR doesn't break a line in a pre.
  get('disk-text').textContent = disk?.markdown.replace(/\r\n?/g, '\n') ?? ''
}

function accept(disk) {
  file = { ...file, markdown: disk.markdown, revision: disk.revision }
  setConflict()
  editor.markSaved(file.markdown)
  if (!editor.dirty() && failedSave) {
    failedSave = undefined
    problem()
  }
  controls()
}

function reconcile(disk) {
  // A save can write other line endings than the editor has, so the same revision settles it.
  if (disk.revision === file.revision) return accept({ ...disk, markdown: file.markdown })
  const action = diskChange(file.markdown, editor.text(), disk.markdown, !!conflict)
  if (action === 'conflict') {
    setConflict(disk)
    return controls()
  }
  if (action === 'replace') editor.replace(disk.markdown)
  accept(disk)
}

get('view-disk').onclick = () => diskViewer.showModal()
get('close-disk').onclick = () => diskViewer.close()
get('keep').onclick = () => accept(conflict)
get('take').onclick = () => {
  editor.replace(conflict.markdown)
  accept(conflict)
}
get('copy').onclick = () => editor.copySource()

// Serialize disk reads with saves. A change during either operation needs a fresh read afterwards.
async function refresh(change) {
  if (!file && !switching && change?.id === files.value && change.revision) return open(files.value)
  if (change && change.id !== file?.id && change.id !== switching) return
  pending = change ?? true
  if (reading || saving || switching || !file) return
  reading = true
  while (pending && !saving && !switching) {
    const { unavailable } = pending
    pending = false
    if (unavailable) {
      problem(unavailable.message + ' ' + unavailable.repair)
      diskUnreadable = true
      controls()
      continue
    }
    const disk = await api.read(file.id)
    if (saving || switching || pending) continue
    problem(disk.problem || failedSave)
    diskUnreadable = !!disk.problem
    if (diskUnreadable) controls()
    else reconcile(disk)
  }
  reading = false
}

async function save() {
  if (!file || !editor.dirty() || conflict || switching || saving) return
  saving = true
  controls()
  const markdown = editor.text()
  const reply = await api.save(file.id, markdown, file.revision)
  failedSave = reply.problem
  problem(failedSave)
  if (reply.conflict) {
    diskUnreadable = false
    reconcile(reply.conflict)
  } else if (!reply.problem) accept({ markdown, revision: reply.revision })
  saving = false
  controls()
  if (pending || reading) void refresh()
}

async function open(id) {
  switching = id
  controls()
  const next = await api.read(id)
  switching = undefined
  if (next.problem) {
    const name = [...files.options].find((option) => option.value === id).text
    problem([failedSave, (file ? name + ': ' : '') + next.problem].filter(Boolean).join(' '))
  } else if (!(editor.dirty() || conflict) || confirm('Discard your unsaved changes and switch files?')) {
    failedSave = undefined
    problem()
    file = next
    setConflict()
    diskUnreadable = false
    main.hidden = false
    document.title = next.name + ' · Relay preview'
    editor.open(next)
  }
  files.value = file?.id ?? id
  controls()
  if (pending || reading) void refresh()
}

files.onchange = () => open(files.value)
// The address holds the token, so a link in the document must not replace it.
main.addEventListener('click', (event) => {
  const link = event.target.closest('a[href]')
  if (!link || event.defaultPrevented) return
  const href = link.getAttribute('href')
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return link.setAttribute('target', '_blank')
  event.preventDefault()
  if (href.startsWith('#'))
    [...main.querySelectorAll('[id]')]
      .find(({ id }) => [id, encodeURIComponent(id)].includes(href.slice(1)))
      ?.scrollIntoView()
  else problem('Preview does not follow links to other files. Run relay preview with that file to open it.')
})
window.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    void save()
  }
})
window.addEventListener('beforeunload', (event) => {
  if (editor.dirty() || saving || conflict) {
    event.preventDefault()
    event.returnValue = true
  }
})

async function start() {
  if (api.problem) return problem(api.problem)
  const list = await api.list()
  if (list.problem) return problem(list.problem)
  for (const { id, name } of list.files) files.add(new Option(name, id))
  if (list.files.length === 1) {
    const path = document.createElement('bdi')
    path.textContent = get('name').title = list.files[0].name
    get('name').append(path)
  }
  else {
    get('name').hidden = true
    files.hidden = false
  }
  void api.follow(refresh, (message) => (get('connection').textContent = message))
  await open(files.value)
}
void start()
