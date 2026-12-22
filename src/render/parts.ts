import type { Box, Content, Facts, Part, State } from '../contract.js'
import { glyphs, marks } from './glyphs.js'
import { escape, inverse, text, waiting, type Ink } from './ink.js'

function icon(path: string, x: number, y: number, color: string, solid = false) {
  return `<path transform="translate(${x} ${y})" d="${path}" fill="${solid ? color : 'none'}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
}

function status(state: State, x: number, y: number, p: Ink) {
  const color = {
    idle: p.muted,
    waiting: p === inverse ? '#f4b740' : p.ink,
    running: p.action,
    failed: p.failed,
    done: p.done,
  }[state]
  return (
    icon(marks[state], x, y - 11, color, state === 'waiting' || state === 'running') +
    text(state[0].toUpperCase() + state.slice(1), x + 17, y, color, 650)
  )
}

function outline(n: Part, box: Box, p: Ink, held: boolean, plain: boolean) {
  const { w, h } = box
  const stroke = held ? p.ink : n.outside ? p.muted : p.stroke
  // Without a story, a fill separates storage and decisions from the parts that do the work.
  const kept = plain && (n.shape === 'cylinder' || n.shape === 'diamond')
  const fill = n.outside && p !== waiting ? p.outside : kept ? p.tint : p.face
  const line = `class="face" fill="${fill}" stroke="${stroke}" stroke-width="${held ? 2.3 : n.inside ? 2 : 1.25}" ${n.outside ? 'stroke-dasharray="5 4"' : ''}`
  if (n.shape === 'diamond') return `<path ${line} d="M0 ${h / 2}L${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}Z"/>`
  if (n.shape === 'cylinder')
    return (
      `<path ${line} d="M0 7C0 -2 ${w} -2 ${w} 7V${h - 7}c0 9 -${w} 9 -${w} 0Z"/>` +
      `<path fill="none" stroke="${stroke}" stroke-width="${held ? 2.3 : n.inside ? 2 : 1.25}" d="M0 7c0 9 ${w} 9 ${w} 0"/>`
    )
  let face = `<rect ${line} width="${w}" height="${h}" rx="${n.shape === 'round' ? 14 : 4}"/>`
  if (n.kind === 'external') {
    let d = ''
    for (let i = 0; i < w + h; i += 7) {
      const start = Math.max(2, i - h + 2),
        end = Math.min(i - 2, w - 2)
      if (end > start) d += `M${start} ${i - start}L${end} ${i - end}`
    }
    face += `<path fill="none" stroke="${p.hatch}" stroke-width=".8" d="${d}"/>`
  }
  return face
}

function lines(
  content: string[],
  x: number,
  y: number,
  color: string,
  weight = 400,
  size = 13,
  options = '',
) {
  return content
    .map((line, i) => text(line, x, y + i * (size === 15 ? 20 : 18), color, weight, size, options))
    .join('')
}

function board(box: Content, facts: Facts) {
  const question = box.rows.some((row) => facts[row.id].state === 'waiting')
  function strip(y: number, height: number, highlight: boolean) {
    return `<rect x="10" y="${y}" width="${box.w - 20}" height="${height}" rx="2" fill="${highlight ? waiting.face : '#1e2a33'}"/>`
  }
  const rows = box.rows
    .map((row) => {
      const state = facts[row.id].state,
        p = state === 'waiting' ? waiting : inverse
      return (
        strip(row.y, row.h, p === waiting) +
        lines(row.lines, 20, row.y + 19, p.ink, 650) +
        status(state, box.w - 88, row.y + 19, p)
      )
    })
    .join('')
  const detail = box.details.find((d) => d.text === facts[box.id].detail)
  if (!detail) return rows
  return (
    rows +
    strip(box.detailY - 19, 18 * Math.max(...box.details.map((d) => d.lines.length)) + 10, question) +
    lines(detail.lines, 20, box.detailY, question ? waiting.ink : inverse.ink, 550)
  )
}

function content(n: Part, b: Content, facts: Facts, p: Ink, center: boolean) {
  const fact = facts[n.id],
    held = !!fact.owner
  const role = n.kind !== 'service'
  const titleEnd = b.titleY + (b.lines.length - 1) * 20
  let body = n.kind !== 'service' ? icon(held ? glyphs.lock : glyphs[n.kind], 14, b.titleY - 14, p.ink) : ''
  body += lines(
    b.lines,
    center ? b.w / 2 : role ? 38 : 14,
    b.titleY,
    n.outside ? p.muted : p.ink,
    650,
    15,
    center ? 'text-anchor="middle"' : '',
  )
  body += lines(b.subtitle, 14, titleEnd + 18, p.muted)
  if (n.status) body += status(fact.state, 14, titleEnd + 18 * b.subtitle.length + 23, p)
  if (b.rows.length) body += board(b, facts)
  else if (fact.detail)
    body += lines(b.details.find((d) => d.text === fact.detail)!.lines, 14, b.detailY, p.ink)
  if (b.ownerLines) {
    if (held && !role) body += icon(glyphs.lock, 14, b.ownerY! - 14, p.ink)
    body += lines(
      b.ownerLines.find((o) => o.id === fact.owner)!.lines,
      held && !role ? 36 : 14,
      b.ownerY!,
      held ? p.ink : p.muted,
      600,
    )
  }
  if (n.inside)
    body +=
      text(n.inside + ' inside', 14, b.h - 15, p.action, 650) +
      icon(glyphs.inside, b.w - 30, b.h - 28, p.action)
  return body
}

/** Tells whether a box shows its name and nothing else, at every step. */
export function onlyName(n: Part, b: Box) {
  const { subtitle, rows, details, ownerLines } = b.content ?? b
  return (
    n.kind === 'service' &&
    ![n.status, n.inside, ownerLines, subtitle.length, rows.length, details.length].some(Boolean)
  )
}

/** A settled plate keeps the exact same bounds as every other step. */
export function plate(n: Part, b: Box, facts: Facts, ink: Ink, centered: boolean, plain: boolean) {
  const fact = facts[n.id]
  const p = n.rows.length
    ? inverse
    : fact.state === 'waiting'
      ? waiting
      : n.kind === 'gateway'
        ? inverse
        : ink
  const inner = b.content ?? b
  const offset = `translate(${(b.w - inner.w) / 2} ${(b.h - inner.h) / 2})`
  const halo =
    n.kind === 'external'
      ? `paint-order="stroke" stroke="${p.face}" stroke-width="3" stroke-linejoin="round"`
      : ''
  return (
    `<g data-node="${escape(n.id)}" data-palette="${p === ink ? 'base' : 'fixed'}" data-state="${fact.state}" transform="translate(${b.x} ${b.y})">` +
    outline(n, b, p, !!fact.owner, plain) +
    `<g transform="${offset}" ${halo}>` +
    content(n, inner, facts, p, centered || (n.shape === 'diamond' && !b.content)) +
    '</g></g>'
  )
}
