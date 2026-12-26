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
const theme = get('theme')
const api = connect(location.hash)
let file, conflict, saving, switching, reading, pending, failedSave
const editor = mountPlayground(main, {
  worker: () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
  onSave: save,
  changeTheme,
  onChange() {
    if (conflict && conflict.markdown === editor.text()) return accept(conflict)
    controls()
  },
})

function changeTheme() {
  const dark = theme.ariaPressed !== 'true'
  theme.ariaPressed = String(dark)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  return editor.setTheme(document.documentElement.dataset.theme)
}
theme.onclick = changeTheme
if (matchMedia('(prefers-color-scheme: dark)').matches) changeTheme()

function problem(message) {
  get('problem').hidden = !message
  get('problem').querySelector('span').textContent = message
  get('copy').hidden = !file
}

function controls() {
  files.disabled = !!(saving || switching)
  get('conflict').hidden = !conflict
  editor.saveState(!editor.dirty() || !!(saving || switching || conflict), saving)
}

function accept(disk) {
  file = { ...file, markdown: disk.markdown, revision: disk.revision }
  conflict = undefined
  editor.markSaved(file.markdown)
  if (!editor.dirty() && failedSave) {
    failedSave = undefined
    problem()
  }
  controls()
}

function reconcile(disk) {
  const action = diskChange(file.markdown, editor.text(), disk.markdown, !!conflict)
  if (action === 'conflict') {
    conflict = disk
    return controls()
  }
  if (action === 'replace') editor.replace(disk.markdown)
  accept(disk)
}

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
      continue
    }
    const disk = await api.read(file.id)
    if (saving || switching || pending) continue
    problem(disk.problem || failedSave)
    if (!disk.problem) reconcile(disk)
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
  if (reply.conflict) reconcile(reply.conflict)
  else if (!reply.problem) accept({ markdown, revision: reply.revision })
  saving = false
  controls()
  if (pending || reading) void refresh()
}

async function open(id) {
  switching = id
  controls()
  const next = await api.read(id)
  switching = undefined
  problem(next.problem)
  if (!next.problem && (!(editor.dirty() || conflict) || confirm('Discard your unsaved changes and switch files?'))) {
    failedSave = undefined
    file = next
    conflict = undefined
    main.hidden = false
    document.title = next.name + ' · Relay preview'
    editor.open(next)
  }
  files.value = file?.id ?? id
  controls()
  if (pending || reading) void refresh()
}

files.onchange = () => open(files.value)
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
  if (list.files.length === 1) get('name').textContent = list.files[0].name
  else {
    get('name').hidden = true
    files.hidden = false
  }
  void api.follow(refresh, (message) => (get('connection').textContent = message))
  await open(files.value)
}
void start()
