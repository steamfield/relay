/**
 * Runs in the browser. Takes an SVG that Relay drew and changes how its shapes look, never where they are.
 * A mock only: Relay itself would draw these from a theme.
 */
window.restyle = (host, look, seed) => {
  const svg = host.querySelector('svg')
  const NS = 'http://www.w3.org/2000/svg'
  const paintKeys = new Set(['fill', 'stroke', 'data-fill', 'data-stroke', 'stroke-width', 'class', 'style', 'transform', 'stroke-dasharray', 'stroke-linejoin'])
  const make = (tag, attributes = {}) => {
    const el = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attributes)) if (v !== undefined && v !== null) el.setAttribute(k, v)
    return el
  }
  const geometry = (el) => Object.fromEntries([...el.attributes].filter((a) => !paintKeys.has(a.name)).map((a) => [a.name, a.value]))
  const shape = (el, extra) => make(el.localName, { ...geometry(el), ...extra })
  let state = seed
  const random = () => ((state = (state * 48271) % 2147483647) / 2147483647)
  const spread = (n) => (random() * 2 - 1) * n

  // Color
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
  const mix = (a, b, k) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k))
  const luminance = (c) => rgb(c).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
  const paper = svg.querySelector('rect[data-fill="paper"]')?.getAttribute('fill') ?? '#ffffff'
  const isDark = luminance(paper) < 0.2
  const lineOf = (color, need = 3) => {
    let c = color
    for (let i = 1; i < 40 && contrast(c, paper) < need; i++) c = mix(color, isDark ? '#ffffff' : '#000000', i / 40)
    return c
  }

  // Paths, by hand
  const along = (el) => {
    svg.append(el)
    const length = el.getTotalLength()
    const n = Math.max(2, Math.ceil(length / 5))
    const points = Array.from({ length: n + 1 }, (_, i) => { const p = el.getPointAtLength((length * i) / n); return [p.x, p.y] })
    el.remove()
    return { points, length }
  }
  /** A wobble that is zero at both ends, so an arrow still meets its part. */
  const byHand = (el, amount) => {
    const { points, length } = along(el)
    const [a, b, c, d] = [random() * 6.3, random() * 6.3, 42 + random() * 30, 17 + random() * 8]
    return points.map(([x, y], i) => {
      const s = (length * i) / (points.length - 1)
      const ease = Math.min(1, s / 14, (length - s) / 14)
      const [px, py] = points[Math.max(0, i - 1)], [qx, qy] = points[Math.min(points.length - 1, i + 1)]
      const m = Math.hypot(qx - px, qy - py) || 1
      const off = amount * ease * (Math.sin(s / c * 3 + a) * 0.75 + Math.sin(s / d * 2 + b) * 0.3)
      return `${i ? 'L' : 'M'}${(x - ((qy - py) / m) * off).toFixed(1)} ${(y + ((qx - px) / m) * off).toFixed(1)}`
    }).join('')
  }
  const box = (el) => { const c = shape(el); svg.append(c); const b = c.getBBox(); c.remove(); return b }

  // Definitions
  const defs = make('defs')
  svg.prepend(defs)
  let ids = 0
  const define = (el) => { el.id = `t${seed}-${ids++}`; defs.append(el); return `url(#${el.id})` }
  const patterns = new Map()
  const dots = (color, ground, pitch = 4.5, r = 1.45) => {
    const key = color + ground + pitch + r
    if (!patterns.has(key)) {
      const p = make('pattern', { width: pitch, height: pitch, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' })
      if (ground) p.append(make('rect', { width: pitch, height: pitch, fill: ground }))
      p.append(make('circle', { cx: pitch / 2, cy: pitch / 2, r, fill: color }))
      patterns.set(key, define(p))
    }
    return patterns.get(key)
  }

  /** Dots that grow towards the right edge, inside a shape. */
  const halftone = (el, color) => {
    const b = box(el)
    const clip = make('clipPath'); clip.append(shape(el))
    const g = make('g', { 'clip-path': define(clip) })
    const pitch = 5.5
    let d = ''
    for (let row = 0; row * pitch / 2 < b.height + pitch; row++)
      for (let x = (row % 2) * pitch / 2; x < b.width + pitch; x += pitch) {
        const y = row * pitch / 2
        const r = Math.max(0, (x / b.width) * 0.75 + (y / b.height) * 0.4 - 0.25) * 2.9
        if (r > 0.45) d += `M${(b.x + x - r).toFixed(1)} ${(b.y + y).toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`
      }
    g.append(make('path', { d, fill: color }))
    return g
  }

  const square = (el) => {
    const c = shape(el)
    const rx = Number(c.getAttribute('rx') ?? 0)
    if (c.localName === 'rect' && rx < 14) c.setAttribute('rx', 0)
    return c
  }
  const dress = (el, attributes) => { for (const [k, v] of Object.entries(attributes)) if (v != null) el.setAttribute(k, v); return el }

  /**
   * How each look draws a shape. `job` is the color out of register, or nothing. `edge` keeps the face clear.
   * `area` is a group, which has a ground and no face.
   */
  const shells = {
    blueprint({ el, job, face, line, width, dash, edge, area, small, inChart }) {
      const out = []
      const b = box(el)
      const base = square(el)
      if (inChart) out.push(dress(shape(base), { fill: mix(job ?? face, paper, 0.35) }))
      else if (area) out.push(dress(shape(base), { fill: job, 'fill-opacity': 0.55 }))
      else out.push(dress(shape(base), { fill: job && !edge ? mix(face, job, isDark ? 0.45 : 0.28) : face }))
      if (job && !area && b.width > 24 && b.height > 14) {
        const by = small ? 3 : 4
        const [kx, ky] = [(b.width - 2 * by) / b.width, (b.height - 2 * by) / b.height]
        out.push(dress(shape(base), {
          fill: 'none', stroke: lineOf(job, face === paper || edge ? 3 : 2.4), 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke',
          transform: `translate(${b.x * (1 - kx) + by} ${b.y * (1 - ky) + by}) scale(${kx} ${ky})`,
        }))
      }
      out.push(dress(shape(base), { fill: 'none', stroke: line, 'stroke-width': width > 1.25 ? width : 1.1, 'stroke-dasharray': dash }))
      if (el.localName === 'rect' && !small && !inChart && Number(el.getAttribute('rx') ?? 0) < 14) {
        const [x, y, X, Y, o] = [b.x, b.y, b.x + b.width, b.y + b.height, area ? 9 : 6]
        const at = (px, py, sx, sy) => `M${px + sx * o} ${py}H${px}M${px} ${py + sy * o}V${py}`
        out.push(make('path', { d: at(x, y, -1, -1) + at(X, y, 1, -1) + at(x, Y, -1, 1) + at(X, Y, 1, 1), fill: 'none', stroke: line, 'stroke-width': 0.9 }))
      }
      return out
    },
    sketch({ el, job, face, line, width, dash, edge, area, small, inChart }) {
      const out = []
      if (!area) out.push(dress(shape(el), { fill: face }))
      const marker = () => {
        const b = box(el)
        const thick = area ? 26 : small ? 7 : 15
        const clipTo = make('clipPath')
        const pad = small ? 1 : 4
        clipTo.append(make('rect', { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad + 4, height: b.height + 2 * pad + 4 }))
        const g = make('g', { transform: small ? 'translate(3 3)' : `translate(${area ? 6 : 5} ${area ? 7 : 5})` })
        let d = ''
        const rows = Math.max(1, Math.ceil(b.height / (thick * 0.86)))
        const step = (b.height - thick) / Math.max(1, rows - 1)
        for (let i = 0; i < rows; i++) {
          const y = b.y + thick / 2 + i * step
          const j = area ? 5 : small ? 1 : 3
          d += `M${b.x + thick / 3 + spread(j)} ${y + spread(1)}Q${b.x + b.width / 2} ${y + spread(small ? 1 : 3)} ${b.x + b.width - thick / 3 + spread(j)} ${y + spread(1)}`
        }
        g.append(make('path', { d, fill: 'none', stroke: job, 'stroke-width': thick * 1.06, 'stroke-linecap': 'round' }))
        return g
      }
      const solid = () => {
        const g = make('path', { d: byHand(shape(el), 1.2) + 'Z', fill: job, transform: 'translate(3 2)' })
        return g
      }
      if (job) {
        const color = el.localName === 'rect' && !inChart ? marker() : dress(solid(), inChart ? {} : { transform: 'translate(5 5)' })
        if (edge) out.unshift(color); else out.push(color)
      }
      const strong = small ? 1.2 : 1.5 + (width - 1.25)
      out.push(make('path', { d: byHand(shape(el), small ? 0.6 : 1.5), fill: 'none', stroke: line, 'stroke-width': strong, 'stroke-dasharray': dash, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
      if (!small && !dash) out.push(make('path', { d: byHand(shape(el), 2.1), fill: 'none', stroke: line, 'stroke-width': 0.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
      return out
    },
    press({ el, job, face, line, width, dash, edge, area, small, inChart }) {
      const out = []
      const base = square(el)
      const heavy = area ? 1.5 : small ? 1.75 : 2.5 + (width - 1.25) * 1.4
      if (inChart) out.push(dress(shape(base), { fill: face }), dress(shape(base), { fill: dots(job, mix(face, job, 0.35), 5, 1.9) }))
      else if (area) out.push(dress(shape(base), { fill: dots(mix(job, isDark ? '#ffffff' : '#000000', 0.12), null, 6, 1) }))
      else {
        if (job && edge) out.push(dress(shape(base), { fill: dots(lineOf(job, 1.9), paper, 3.6, 1.5), transform: small ? 'translate(4 4)' : 'translate(6 6)' }))
        out.push(dress(shape(base), { fill: face }))
        if (job && !edge) out.push(small ? dress(shape(base), { fill: dots(job, face, 4.5, 1.7) }) : halftone(base, job))
      }
      out.push(dress(shape(base), { fill: 'none', stroke: area || face !== '#0d0d0d' ? (dash ? line : area ? line : ink) : line, 'stroke-width': heavy, 'stroke-dasharray': dash ? '7 4' : null }))
      return out
    },
    transit({ el, job, face, line, width, dash, edge, area, small, inChart }) {
      const b = box(el)
      const base = shape(el)
      if (base.localName === 'rect') base.setAttribute('rx', inChart ? Math.min(3, b.width / 2) : small ? 6 : area ? 18 : Number(el.getAttribute('rx')) >= 14 ? Number(el.getAttribute('rx')) : 8)
      if (inChart) return [dress(shape(base), { fill: lineOf(job, 2.2) })]
      if (area) return [dress(shape(base), { fill: job }), dress(shape(base), { fill: 'none', stroke: line, 'stroke-width': 1.25 })]
      const color = job ? lineOf(job) : dash ? line : ink
      const out = [dress(shape(base), { fill: job && !edge ? mix(face, job, isDark ? 0.35 : 0.16) : face })]
      out.push(dress(shape(base), { fill: 'none', stroke: color, 'stroke-width': small ? 3 : 3.5 + (width - 1.25) * 1.6, 'stroke-dasharray': dash ? '9 5' : null }))
      return out
    },
    blocks({ el, job, face, line, width, dash, edge, area, small, inChart, bar }) {
      const b = box(el)
      const k = inChart ? 5 : small ? 4 : area ? 7 : 6
      const neutral = isDark ? '#59647a' : '#a9b3c4'
      const color = job ?? neutral
      const top = inChart ? job : area ? mix(job, paper, 0.35) : job && !edge ? job : face === paper || !job ? mix(face, isDark ? '#ffffff' : '#1c2333', face === paper || luminance(face) > 0.9 ? 0.045 : 0) : face
      const [right, under] = isDark
        ? [mix(color, '#000000', 0.22), mix(color, '#000000', 0.42)]
        : [mix(color, '#1c2333', 0.16), mix(color, '#1c2333', 0.36)]
      const base = square(el)
      const rim = lineOf(mix(color, '#1c2333', isDark ? 0 : 0.4), area ? 1.6 : 3)
      const out = []
      const [x, y, X, Y] = [b.x, b.y, b.x + b.width, b.y + b.height]
      const poly = (d, fill) => make('path', { d, fill, stroke: fill, 'stroke-width': 0.5, 'stroke-linejoin': 'round' })
      if (bar) out.push(poly(`M${X} ${y}l${k} ${k}V${Y}h${-k}Z`, right))
      else if (el.localName === 'rect' && Number(el.getAttribute('rx') ?? 0) < 14 && !inChart || (inChart && el.localName === 'rect')) {
        out.push(poly(`M${X} ${y}l${k} ${k}V${Y + k}l${-k} ${-k}Z`, right), poly(`M${x} ${Y}l${k} ${k}H${X + k}l${-k} ${-k}Z`, under))
      } else for (let i = k; i > 0; i--) out.push(dress(shape(base), { fill: i > k / 2 ? under : under, transform: `translate(0 ${i})` }))
      out.push(dress(shape(base), { fill: top, stroke: dash ? line : rim, 'stroke-width': dash ? 1.5 : small ? 0.9 : width > 1.25 ? width : 1, 'stroke-dasharray': dash }))
      return out
    },
  }
  const ink = svg.querySelector('[data-fill="ink"]')?.getAttribute('fill') ?? (isDark ? '#ffffff' : '#111111')
  const draw = shells[look]
  const read = (el, name) => { const v = el.getAttribute(name); return v && v !== 'none' ? v : undefined }

  // A colored shape is three elements: a face, its color moved, and the outline.
  const same = (a, b) => a && b && a.localName === b.localName && JSON.stringify(geometry(a)) === JSON.stringify(geometry(b))
  const moved = (el) => /^translate\([3-9][ ,][3-9]\)$/.test(el?.getAttribute('transform') ?? '') && read(el, 'fill')
  const done = new Set()
  for (const a of [...svg.querySelectorAll('rect,path,circle')]) {
    if (done.has(a) || !a.isConnected) continue
    const b = a.nextElementSibling, c = b?.nextElementSibling
    // A bar stops its color at the axis, so the middle element is shorter there than the other two.
    const number = (el, name) => Number(el?.getAttribute(name) ?? NaN)
    const bar = same(a, c) && a.localName === 'rect' && b.localName === 'rect' && read(b, 'fill') &&
      number(b, 'x') > number(a, 'x') && number(b, 'x') - number(a, 'x') < 7 && number(b, 'width') === number(a, 'width')
    const trio = bar || (same(a, b) && same(b, c) && (moved(a) || moved(b)))
    if (trio) {
      const slab = moved(a) ? a : b, back = moved(a) ? b : a
      const inChart = !!a.closest('[data-node="picture"]')
      const size = box(a)
      const area = !read(back, 'fill') && !inChart
      const parts = draw({
        el: a, job: read(slab, 'fill'), face: read(back, 'fill'), line: read(c, 'stroke') ?? ink,
        width: Number(c.getAttribute('stroke-width') ?? 1), dash: c.getAttribute('stroke-dasharray'),
        edge: slab === a || (inChart && !!read(c, 'fill')), area, small: !inChart && !area && size.height <= 20, inChart, bar,
      })
      a.replaceWith(...parts)
      b.remove(); c.remove()
      for (const p of parts) done.add(p)
      continue
    }
    const outlined = read(a, 'fill') && read(a, 'stroke') && a.classList.contains('face')
    if (outlined && a.localName !== 'g') {
      const size = box(a)
      const parts = draw({
        el: a, face: read(a, 'fill'), line: read(a, 'stroke'), width: Number(a.getAttribute('stroke-width') ?? 1),
        dash: a.getAttribute('stroke-dasharray'), edge: true, small: size.height <= 20,
      })
      a.replaceWith(...parts)
      for (const p of parts) done.add(p)
    }
  }

  // Second lines, such as the lid of a store, and inner outlines.
  for (const el of svg.querySelectorAll('[data-node] > path[fill="none"], [data-node] > .shell ~ path[fill="none"]')) {
    if (done.has(el) || Number(el.getAttribute('stroke-width')) < 1) continue
    if (look === 'sketch') el.setAttribute('d', byHand(shape(el), 1))
    if (look === 'press') dress(el, { 'stroke-width': 2.5, stroke: ink })
    if (look === 'transit') {
      const jobLine = [...el.parentElement.querySelectorAll('path[stroke-width="3.5"]')][0]?.getAttribute('stroke')
      dress(el, { 'stroke-width': 3, stroke: jobLine ?? ink })
    }
  }

  // Words were checked against the full color of a job. These looks show less of it, so ink is the safe choice.
  if (look !== 'sketch' && look !== 'blocks')
    for (const el of svg.querySelectorAll('[data-fill="storeInk"], [data-fill="laterInk"]')) el.setAttribute('fill', ink)
  // Words in a group have a halo in the color of its ground, which is only dots here.
  if (look === 'press' || look === 'blueprint' || look === 'transit')
    for (const el of svg.querySelectorAll('text[data-stroke$="Ground"]')) {
      const ground = el.getAttribute('stroke')
      el.setAttribute('stroke', look === 'press' ? paper : look === 'blueprint' ? mix(paper, ground, 0.55) : ground)
    }
  for (const el of svg.querySelectorAll('g[transform] > path[stroke-dasharray="4 5"]:first-child')) {
    if (el.closest('[data-route]') || look !== 'transit') continue
    el.setAttribute('stroke-dasharray', '1 7'); el.setAttribute('stroke-width', 4)
  }

  // Links and messages
  const weights = { blueprint: 0.85, sketch: 1.15, press: 1.5, transit: 2.9, blocks: 1.7 }
  const wide = weights[look]
  const links = new Set([...svg.querySelectorAll('[data-route] path, [data-route] line, [data-message] > path, [data-message] > line')])
  for (const el of links) {
    if (!read(el, 'stroke')) continue
    const w = Number(el.getAttribute('stroke-width') ?? 1.5)
    if (look === 'sketch') {
      const hand = make('path', { d: byHand(shape(el), 1.5), fill: 'none', stroke: read(el, 'stroke'), 'stroke-width': w * wide, 'stroke-dasharray': el.getAttribute('stroke-dasharray'), 'stroke-linecap': 'round' })
      el.replaceWith(hand)
      continue
    }
    el.setAttribute('stroke-width', look === 'transit' ? w * 1.8 + 0.5 : w * wide)
    if (look === 'blueprint') el.setAttribute('stroke-linejoin', 'miter')
    if (el.getAttribute('stroke-dasharray') && look === 'transit') el.setAttribute('stroke-dasharray', '1 9')
    if (el.getAttribute('d') && (look === 'transit' || look === 'press' || look === 'blueprint')) {
      const want = look === 'transit' ? 18 : 0
      el.setAttribute('d', bend(el.getAttribute('d'), want))
    }
  }
  /** Rounds the corners of a link again, at another radius. */
  function bend(d, radius) {
    const corners = [...d.matchAll(/([MLQ])([^MLQ]+)/g)].map(([, c, v]) => [c, v.trim().split(/[ ,]+/).map(Number)])
    const points = [corners[0][1]]
    for (const [c, v] of corners) if (c === 'Q') points.push(v.slice(0, 2))
    points.push(corners.at(-1)[1])
    const to = (a, b, r) => { const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const k = Math.min(0.5, r / m); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] }
    let out = 'M' + points[0].join(' ')
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i]
      out += radius ? `L${to(p, points[i - 1], radius).join(' ')}Q${p.join(' ')} ${to(p, points[i + 1], radius).join(' ')}` : `L${p.join(' ')}`
    }
    return out + 'L' + points.at(-1).join(' ')
  }
  const heads = { blueprint: 0.9, sketch: 1.15, press: 1.35, transit: 1.5, blocks: 1.3 }
  for (const el of svg.querySelectorAll('[data-terminal] path, [data-terminal] circle')) {
    const t = el.getAttribute('transform')
    if (el.localName === 'circle' && !t) { el.setAttribute('r', 2.75 * Math.min(1.7, heads[look])); continue }
    if (t) el.setAttribute('transform', `${t} scale(${heads[look]})`)
  }

  if (look === 'blueprint') {
    const grid = make('pattern', { width: 16, height: 16, patternUnits: 'userSpaceOnUse' })
    grid.append(make('path', { d: 'M16 0H0V16', fill: 'none', stroke: isDark ? '#ffffff' : '#12336b', 'stroke-opacity': isDark ? 0.09 : 0.08, 'stroke-width': 1 }))
    const sheet = svg.querySelector('rect[data-fill="paper"]')
    sheet.after(dress(shape(sheet), { fill: define(grid) }))
  }
}
