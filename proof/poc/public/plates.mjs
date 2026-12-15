/** Draw stable component faces and project the same state into cards and board rows. */

const glyphs = {
  client: 'M1 2.5H15V13.5H1Z M1 6H15 M4 4.2h.2',
  worker: 'M1.5 10V1.5H11 M5 5H14.5V14.5H5Z M8 8H11.5 M8 11H10',
  inside: 'M1 4L8 1L15 4L8 7Z M1 8L8 11L15 8 M1 12L8 15L15 12'
}
const circle = 'M1 6a5 5 0 1 1 10 0a5 5 0 1 1 -10 0'
const marks = {
  idle: circle,
  running: circle,
  waiting: 'M1 1H4.5V11H1Z M7.5 1H11V11H7.5Z',
  done: 'M1.5 6L4.5 9L11 2.5',
  failed: circle + ' M4.5 4.5L7.5 7.5 M4.5 7.5L7.5 4.5'
}

function lines(append, parent, name, content, x, y, pitch = 18) {
  content.forEach((text, index) => {
    append(parent, 'text', {class: name, x, y: y + index * pitch}, text)
  })
}

function glyph(append, plate, name, x, y) {
  append(plate, 'path', {
    class: 'glyph', 'aria-hidden': true, d: glyphs[name], transform: `translate(${x} ${y})`
  })
}

function status(append, parent, x, y) {
  const strip = append(parent, 'g', {class: 'status', transform: `translate(${x} ${y})`})
  const icon = append(strip, 'g', {transform: 'translate(0 -11)', 'aria-hidden': true})
  const mark = append(icon,'path')
  const label = append(strip, 'text', {x: 17, y: 0})
  let accent=0
  return (state, strength=0) => {
    if (strength!==accent) {
      accent=strength
      mark.style.scale=strength ? String(1+.32*strength) : ''
    }
    if (parent.dataset.state === state) return
    parent.dataset.state = state
    mark.setAttribute('d', marks[state])
    label.textContent = state[0].toUpperCase() + state.slice(1)
  }
}

function boardRow(append, plate, width, row) {
  const group = append(plate, 'g', {class: 'row', transform: `translate(0 ${row.y})`})
  append(group, 'rect', {x: 10, width: width - 20, height: row.h, rx: 2})
  lines(append, group, 'row-name', row.lines, 20, 19)
  const show = status(append, group, width - 88, 19)
  return (facts,accents) => show(facts[row.id].state,accents?.get(row.id))
}

function details(append, plate, box) {
  const group = append(plate, 'g', {class: 'detail'})
  const board = box.rows.length > 0
  const wrapping = new Map(box.details.map(detail => [detail.text, detail.lines]))
  const maxLines = Math.max(0, ...box.details.map(detail => detail.lines.length))
  let current = ''
  return text => {
    if (text === current) return
    current = text
    group.replaceChildren()
    if (!text) return
    if (board) {
      append(group, 'rect', {
        x: 10, y: box.detailY - 19, width: box.w - 20, height: maxLines * 18 + 10, rx: 2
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
  plate.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    if (!event.repeat) open(node.id)
  })
  append(plate, 'text', {class: 'inside', x: 14, y: box.h - 15}, count)
  glyph(append, plate, 'inside', box.w - 30, box.h - 28)
}

function face(figure, append, node, box, open) {
  const plate = append(figure, 'g', {
    'data-node': node.id, transform: `translate(${box.x} ${box.y})`
  })
  if (node.outside) plate.classList.add('outside')
  if (box.rows.length) plate.classList.add('board')
  append(plate, 'rect', {class: 'face', width: box.w, height: box.h, rx: 2})
  const role = node.kind === 'client' || node.kind === 'worker'
  const plain = !node.status && !node.inside && !box.subtitle.length && !box.rows.length
  const extraLines = box.lines.length - 1
  const baseline = plain ? box.h / 2 + 5 - 10 * extraLines : 25
  if (role) glyph(append, plate, node.kind, 14, baseline - 14)
  lines(append, plate, 'name', box.lines, role ? 38 : 14, baseline, 20)
  const nameEnd = baseline + 20 * extraLines
  lines(append, plate, 'subtitle', box.subtitle, 14, nameEnd + 18)
  const showStatus = node.status && status(append, plate, 14, nameEnd + 18 * box.subtitle.length + 23)
  const rows = box.rows.map(row => boardRow(append, plate, box.w, row))
  const showDetail = box.details.length && details(append, plate, box)
  if (node.inside) drillIn(append, plate, node, box, open)
  return (facts,accents) => {
    const fact = facts[node.id]
    if (showStatus) showStatus(fact.state,accents?.get(node.id))
    if (showDetail) showDetail(fact.detail)
    for (const row of rows) row(facts,accents)
  }
}

/** Mount plates in authored tab order, independent of visual rank. */
export function plates(figure, append, view, open) {
  const boxes = new Map(view.geometry.boxes.map(box => [box.id, box]))
  const painters = view.nodes.map(node => face(figure, append, node, boxes.get(node.id), open))
  return (facts,response) => {
    const accents=response && new Map(response.phase.writes.map(([id])=>[id,response.strength]))
    for (const paint of painters) paint(facts,accents)
  }
}
