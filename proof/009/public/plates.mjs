/** Draw stable component faces and project the same state into cards and board rows. */

const glyphs = {
  client: 'M1 2.5H15V13.5H1Z M1 6H15 M4 4.2h.2',
  worker: 'M1.5 10V1.5H11 M5 5H14.5V14.5H5Z M8 8H11.5 M8 11H10',
  lock: 'M3 7H13V15H3Z M5 7V4a3 3 0 0 1 6 0v3 M8 10v2',
  host: 'M1 2H15V8H1Z M1 10H15V15H1Z M4 5H6 M4 12.5H6',
  queue: 'M1 3H15 M1 8H11 M1 13H15 M13 6L15 8L13 10',
  gateway: 'M1 8H6L10 3H15 M6 8L10 13H15 M12 1L15 3L12 5 M12 11L15 13L12 15',
  external: 'M7 3H2V14H13V9 M8 2H14V8 M14 2L7 9',
  inside: 'M1 4L8 1L15 4L8 7Z M1 8L8 11L15 8 M1 12L8 15L15 12',
}
const circle = 'M1 6a5 5 0 1 1 10 0a5 5 0 1 1 -10 0'
const marks = {
  idle: circle,
  running: circle,
  waiting: 'M1 1H4.5V11H1Z M7.5 1H11V11H7.5Z',
  done: 'M1.5 6L4.5 9L11 2.5',
  failed: circle + ' M4.5 4.5L7.5 7.5 M4.5 7.5L7.5 4.5',
}

function lines(append, parent, name, content, x, y, pitch = 18) {
  content.forEach((text, index) => {
    append(parent, 'text', { class: name, x, y: y + index * pitch }, text)
  })
}

function glyph(append, plate, name, x, y) {
  append(plate, 'path', {
    class: 'glyph',
    'aria-hidden': true,
    d: glyphs[name],
    transform: `translate(${x} ${y})`,
  })
}

function status(append, parent, x, y) {
  const strip = append(parent, 'g', { class: 'status', transform: `translate(${x} ${y})` })
  const icon = append(strip, 'g', { transform: 'translate(0 -11)', 'aria-hidden': true })
  const mark = append(icon, 'path')
  const label = append(strip, 'text', { x: 17, y: 0 })
  let accent = 0
  return (state, strength = 0) => {
    if (strength !== accent) {
      accent = strength
      mark.style.scale = strength ? String(1 + 0.32 * strength) : ''
    }
    if (parent.dataset.state === state) return
    parent.dataset.state = state
    mark.setAttribute('d', marks[state])
    label.textContent = state[0].toUpperCase() + state.slice(1)
  }
}

function boardRow(append, plate, width, row) {
  const group = append(plate, 'g', { class: 'row', transform: `translate(0 ${row.y})` })
  append(group, 'rect', { x: 10, width: width - 20, height: row.h, rx: 2 })
  lines(append, group, 'row-name', row.lines, 20, 19)
  const show = status(append, group, width - 88, 19)
  return (facts, accents) => show(facts[row.id].state, accents?.get(row.id))
}

function details(append, plate, box) {
  const group = append(plate, 'g', { class: 'detail' })
  const board = box.rows.length > 0
  const wrapping = new Map(box.details.map((detail) => [detail.text, detail.lines]))
  const maxLines = Math.max(0, ...box.details.map((detail) => detail.lines.length))
  let current = ''
  return (text) => {
    if (text === current) return
    current = text
    group.replaceChildren()
    if (!text) return
    if (board) {
      append(group, 'rect', {
        x: 10,
        y: box.detailY - 19,
        width: box.w - 20,
        height: maxLines * 18 + 10,
        rx: 2,
      })
    }
    lines(append, group, 'detail-line', wrapping.get(text), board ? 20 : 14, box.detailY)
  }
}

function drillIn(append, plate, node, box, open) {
  const count = `${node.inside} inside`
  plate.setAttribute('role', 'button')
  plate.setAttribute('aria-label', `Open ${node.label}, ${count}`)
  plate.setAttribute('tabindex', '0')
  plate.addEventListener('click', () => open(node.id))
  plate.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (!event.repeat) open(node.id)
  })
  append(plate, 'text', { class: 'inside', x: 14, y: box.h - 15 }, count)
  glyph(append, plate, 'inside', box.w - 30, box.h - 28)
}

function face(figure, append, node, box, open) {
  const plate = append(figure, 'g', {
    'data-node': node.id,
    transform: `translate(${box.x} ${box.y})`,
  })
  if (node.outside) plate.classList.add('outside')
  if (box.rows.length) plate.classList.add('board')
  const { w, h } = box
  plate.dataset.kind = node.kind
  const decision = node.shape === 'diamond'
  if (decision) {
    append(plate, 'path', {
      class: 'face',
      d: 'M0 ' + h / 2 + 'L' + w / 2 + ' 0L' + w + ' ' + h / 2 + 'L' + w / 2 + ' ' + h + 'Z',
    })
    plate.classList.add('decision')
  } else if (node.shape === 'cylinder') {
    append(plate, 'path', {
      class: 'face',
      d:
        'M0 7C0 -2 ' +
        w +
        ' -2 ' +
        w +
        ' 7V' +
        (h - 7) +
        'c0 9 -' +
        w +
        ' 9 -' +
        w +
        ' 0Z M0 7c0 9 ' +
        w +
        ' 9 ' +
        w +
        ' 0',
    })
  } else append(plate, 'rect', { class: 'face', width: w, height: h, rx: node.shape === 'round' ? 14 : 4 })
  if (node.kind === 'external') {
    const hatch = []
    for (let x = 0; x < w + h; x += 7) {
      const start = Math.max(2, x - h + 2),
        end = Math.min(x - 2, w - 2)
      if (end > start) hatch.push('M' + start + ' ' + (x - start) + 'L' + end + ' ' + (x - end))
    }
    append(plate, 'path', { class: 'hatch', d: hatch.join(' ') })
  }
  const inner = box.content
  const content = inner
    ? append(plate, 'g', { transform: 'translate(' + (w - inner.w) / 2 + ' ' + (h - inner.h) / 2 + ')' })
    : plate
  return decorate(append, plate, content, node, inner ?? box, open, decision && !inner)
}

function decorate(append, surface, plate, node, box, open, decision) {
  const { w, titleY: baseline } = box
  const role = Object.hasOwn(glyphs, node.kind)
  const owner = box.ownerLines && append(plate, 'g', { class: 'ownership' })
  let holder
  if (owner && !role) {
    glyph(append, plate, 'lock', 14, box.ownerY - 14)
    plate.lastElementChild.classList.add('lock')
  }
  if (role) {
    glyph(append, plate, node.kind, 14, baseline - 14)
    if (owner) {
      glyph(append, plate, 'lock', 14, baseline - 14)
      plate.lastElementChild.classList.add('lock')
    }
  }
  lines(append, plate, 'name', box.lines, decision ? w / 2 : role ? 38 : 14, baseline, 20)
  const nameEnd = baseline + 20 * (box.lines.length - 1)
  lines(append, plate, 'subtitle', box.subtitle, 14, nameEnd + 18)
  const showStatus = node.status && status(append, plate, 14, nameEnd + 18 * box.subtitle.length + 23)
  const rows = box.rows.map((row) => boardRow(append, plate, box.w, row))
  const showDetail = box.details.length && details(append, plate, box)
  if (node.inside) drillIn(append, plate, node, box, open)
  return (facts, accents) => {
    const fact = facts[node.id]
    if (owner && holder !== fact.owner) {
      holder = fact.owner
      surface.classList.toggle('held', !!holder)
      owner.replaceChildren()
      const entry = box.ownerLines.find((entry) => entry.id === (holder ?? null))
      lines(append, owner, 'owner-name', entry.lines, !role && holder ? 36 : 14, box.ownerY)
    }
    if (showStatus) {
      showStatus(fact.state, accents?.get(node.id))
      if (surface !== plate) surface.dataset.state = fact.state
    }
    if (showDetail) showDetail(fact.detail)
    for (const row of rows) row(facts, accents)
  }
}

/** Mount plates in authored tab order, independent of visual rank. */
export function plates(figure, append, view, open) {
  const boxes = new Map(view.geometry.boxes.map((box) => [box.id, box]))
  const painters = view.nodes.map((node) => face(figure, append, node, boxes.get(node.id), open))
  return (facts, response) => {
    const accents = response && new Map(response.phase.writes.map(([id]) => [id, response.strength]))
    for (const paint of painters) paint(facts, accents)
  }
}
