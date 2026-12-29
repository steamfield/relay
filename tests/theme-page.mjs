/**
 * Measures drawings in a browser, for the checks of every theme. These run in the page. They only use each other,
 * because the page gets them as text.
 */

/** Who an element belongs to, in the words of a failure. */
function nameOf(element) {
  const of = element.closest('[data-node],[data-group],[data-route],[data-terminal]')
  if (of) return of.dataset.node ?? of.dataset.group ?? of.dataset.route ?? of.dataset.terminal
  if (element.closest('[data-legend]')) return 'the legend'
  return element.textContent ? `“${element.textContent}”` : 'a ' + element.tagName
}

/** Draws a changed copy of a drawing at twice its size, and returns its pixels as numbers. */
async function photograph(svg, change = () => {}) {
  const copy = svg.cloneNode(true)
  change(copy)
  const image = new Image()
  image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(copy))
  await image.decode()
  return pixelsOf(image, svg.width.baseVal.value * 2, svg.height.baseVal.value * 2)
}

function pixelsOf(image, width, height) {
  const canvas = new OffscreenCanvas(Math.ceil(width), Math.ceil(height))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0, width, height)
  const colors = new Uint32Array(context.getImageData(0, 0, canvas.width, canvas.height).data.buffer)
  /** The color at a place in the drawing's own pixels, blue first. Outside the drawing it's undefined. */
  const at = (x, y) => {
    const [column, row] = [Math.floor(x * 2), Math.floor(y * 2)]
    return column < 0 || row < 0 || column >= canvas.width || row >= canvas.height
      ? undefined : colors[row * canvas.width + column] & 0xffffff
  }
  return { colors, width: canvas.width, at }
}

function luminance(color) {
  const known = (luminance.known ??= new Map())
  if (!known.has(color)) {
    const [r, g, b] = [color & 255, (color >> 8) & 255, (color >> 16) & 255].map((byte) =>
      byte <= 10 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4)
    known.set(color, 0.2126 * r + 0.7152 * g + 0.0722 * b)
  }
  return known.get(color)
}

function contrastOf(a, b) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Reads `rgb(…)` or `#rrggbb` as the number a pixel of it has. */
function colorOf(written) {
  const [r, g, b] = written.startsWith('#')
    ? [1, 3, 5].map((at) => parseInt(written.slice(at, at + 2), 16)) : written.match(/[\d.]+/g).map(Number)
  return r | (g << 8) | (b << 16)
}
const hexOf = (color) => '#' + [0, 8, 16].map((by) => ((color >> by) & 255).toString(16).padStart(2, '0')).join('')

/** Points along an outline, with the direction across it. */
function along(shape, gap, withDirection = true) {
  const length = shape.getTotalLength()
  const matrix = shape.getScreenCTM()
  const place = (at) => shape.getPointAtLength(at).matrixTransform(matrix)
  const count = Math.max(8, Math.ceil(length / gap))
  return Array.from({ length: count }, (_, i) => {
    const at = ((i + 0.5) / count) * length
    const { x, y } = place(at)
    if (!withDirection) return { x, y }
    const a = place(Math.max(0, at - 0.5))
    const b = place(Math.min(length, at + 0.5))
    const size = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { x, y, across: [(a.y - b.y) / size, (b.x - a.x) / size] }
  })
}

/**
 * Tells whether something drawn later in the same drawing is on top of a line at a place. The color and the
 * outline of a part are drawn after its face, and belong to it.
 */
function isUnder(line, { x, y }) {
  const root = line.closest('svg')
  const top = document.elementFromPoint(x, y)
  if (!top || top === line || top === root || !root.contains(top)) return false
  if (line.matches('.face') && top.parentNode === line.parentNode) return false
  return !!(line.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING)
}

/**
 * How much of a line can be seen: the share of its length where something within 4 px stands out 3 to 1.
 * Where Relay draws words or something else over it, it doesn't count.
 */
function visible(line, shot, words) {
  // Across the very end of a link lies the outline of the part it meets.
  const ends = line.closest('[data-route]') ? [0, line.getTotalLength()]
    .map((at) => line.getPointAtLength(at).matrixTransform(line.getScreenCTM())) : []
  const isAtEnd = ({ x, y }) => ends.some((end) => Math.hypot(end.x - x, end.y - y) < 3)
  const isOnWord = ({ x, y }) => words.some(({ left, right, top, bottom }) =>
    x > left - 4 && x < right + 4 && y > top - 4 && y < bottom + 4)
  const points = along(line, 5).filter((point) => shot.at(point.x, point.y) !== undefined &&
    !isUnder(line, point) && !isAtEnd(point) && !isOnWord(point))
  if (!points.length) return 1
  const seen = points.filter(({ x, y, across: [dx, dy] }) => {
    const near = []
    for (let by = -4; by <= 4; by += 0.5) near.push(shot.at(x + dx * by, y + dy * by))
    const lights = near.filter((color) => color !== undefined).map(luminance)
    return (Math.max(...lights) + 0.05) / (Math.min(...lights) + 0.05) >= 3
  }).length
  // On a short link a single place, where its arrow begins, would be a sixth of it.
  return seen > 1 && seen === points.length - 1 ? 1 : seen / points.length
}

/** Tells whether enough of a line is there. A dashed one has gaps, and its dashes can fall between two points. */
function isSeen(line, share) {
  const dashed = line.closest('[stroke-dasharray]')
  if (!dashed) return share >= 0.85
  const [dash, gap] = dashed.getAttribute('stroke-dasharray').split(' ').map(Number)
  // Round caps make a dash longer, by less than the line's width because they narrow. A dot is a dash of no length.
  const width = Number(dashed.getAttribute('stroke-width') ?? 1)
  const cap = dashed.getAttribute('stroke-linecap') === 'round' ? 0.75 * width : 0
  return share >= 0.65 * Math.min(1, (dash + cap) / (dash + gap))
}

/** Where each word, part, turn and end of a link is. */
function placesIn(svg) {
  const round = ({ x, y }) => [x, y].map((n) => Math.round(n * 100) / 100).join(' ')
  const spot = (element, x, y) => round(new DOMPoint(x, y).matrixTransform(element.getScreenCTM()))
  const parts = [...svg.querySelectorAll('[data-node]')].map((part) => {
    const face = part.querySelector('.face')
    const { x, y, width, height } = face?.getBBox() ?? new DOMRect()
    return { part, face: face ?? part, x, y, right: x + width, bottom: y + height }
  })
  return {
    word: [...svg.querySelectorAll('text')].map((text) =>
      [nameOf(text), text.textContent, spot(text, Number(text.getAttribute('x')), Number(text.getAttribute('y')))]),
    part: parts.map(({ part, face, x, y, right, bottom }) => {
      const corners = [spot(face, x, y), ...face.matches('g.face') ? [] : [spot(face, right, bottom)]]
      return [nameOf(part), 'its outline', corners.join(' ')]
    }),
    print: parts.filter(({ face }) => face.matches('g.face')).map(({ part, face, right, bottom }) =>
      [nameOf(part), 'its far corner', spot(face, right, bottom)]),
    link: [...svg.querySelectorAll('[data-route] path')].map((path) => {
      const turns = [...path.getAttribute('d').matchAll(/Q([\d.-]+) ([\d.-]+)/g)].map(([, x, y]) => spot(path, +x, +y))
      return [nameOf(path), 'its turns', turns.join(', ')]
    }),
    line: [...svg.querySelectorAll('[data-route] path')].flatMap((path) =>
      [['its start', 0], ['its last point', path.getTotalLength()]].map(([what, at]) => {
        const { x, y } = path.getPointAtLength(at)
        return [nameOf(path), what, spot(path, x, y)]
      })),
    end: [...svg.querySelectorAll('[data-terminal] [transform^=translate]')].map((mark) =>
      [nameOf(mark), 'its end', spot(mark, 0, 0)]),
  }
}

/**
 * Compares where everything is. An end can move with a print, but only as far as `slack`, and
 * its line stops up to 1 px sooner under a larger mark. The face of a chart is all
 * of its drawing, so its far corner is up to 6 px away where a theme prints inside the outline.
 */
function movedIn(svg, own, slack) {
  const [now, usual] = [placesIn(svg), placesIn(own)]
  const slacks = { end: slack, line: slack + 1, print: Math.hypot(6, 6) + 0.1 }
  const near = (a, b, room) => Math.hypot(...a.split(' ').map((n, i) => n - b.split(' ')[i])) <= room
  return Object.keys(usual).flatMap((kind) => now[kind].length !== usual[kind].length
    ? [['the drawing', `${now[kind].length} of kind ${kind}, not ${usual[kind].length}`]]
    : usual[kind].flatMap(([name, what, place], i) => {
      const [, said, at] = now[kind][i]
      const isSame = said === what && (at === place || (kind in slacks && near(at, place, slacks[kind])))
      return isSame ? [] : [[name, `${said} at ${at}, not ${what} at ${place}`]]
    }))
}

/** Finds ends of links that touch neither the outline of a part nor the print beside it. */
function looseEnds(svg, own, shot, links) {
  const outlines = new Map()
  const outlineOf = (id) => {
    if (!outlines.has(id)) {
      const name = CSS.escape(id)
      const part = own.querySelector(`[data-node="${name}"], [data-group="${name}"]`)
      // A stack has the outlines of its sheets too.
      const lines = [...part.querySelectorAll('.face, [data-stroke]:not(text)')].filter((line) => line.getTotalLength)
      outlines.set(id, lines.flatMap((line) => along(line, 1, false)))
    }
    return outlines.get(id)
  }
  return [...svg.querySelectorAll('[data-terminal] [transform^=translate]')].flatMap((mark) => {
    const key = nameOf(mark)
    const points = links[key].flatMap(outlineOf)
    if (!points.length) return []
    const { e: x, f: y } = mark.getScreenCTM()
    const distance = (point) => Math.hypot(point.x - x, point.y - y)
    const nearest = points.reduce((best, point) => distance(point) < distance(best) ? point : best)
    const gap = distance(nearest)
    if (gap <= 1.2) return []
    // A print reaches right or down. Look beside the link, because the link itself crosses the gap.
    const [dx, dy] = [(x - nearest.x) / gap, (y - nearest.y) / gap]
    const beyond = shot.at(x + dx * 5 + dy * 7, y + dy * 5 + dx * 7)
    let print = 0, all = 0
    for (let out = 1; out < gap; out += 0.5) for (const side of [-9, -7, -5, 5, 7, 9]) {
      all++
      if (shot.at(nearest.x + dx * out + dy * side, nearest.y + dy * out + dx * side) !== beyond) print++
    }
    return gap < 10 && print / all >= 0.2 ? [] : [[key, `an end is ${gap.toFixed(1)} px from its part`]]
  })
}

/**
 * Reads what is behind each word: every color within 1 px of its letters, and how much of it there is.
 * The outline of a group can run through a word in any look, so what is on one doesn't count.
 */
async function behindWords(svg, bare, groups) {
  const isOnLine = (x, y) => groups.some(({ left, right, top, bottom }) =>
    x > left - 2 && x < right + 2 && y > top - 2 && y < bottom + 2 &&
    !(x > left + 2 && x < right - 2 && y > top + 2 && y < bottom - 2))
  const words = [...svg.querySelectorAll('text, tspan[fill]')].map((word) => ({ word, behind: new Map(), all: 0 }))
  words.forEach(({ word }, i) => { word.dataset.word = i + 1 })
  const letters = await photograph(svg, (copy) => {
    copy.setAttribute('visibility', 'hidden')
    for (const text of copy.querySelectorAll('text')) {
      text.setAttribute('visibility', 'visible')
      text.removeAttribute('stroke')
    }
    for (const word of copy.querySelectorAll('[data-word]'))
      word.setAttribute('fill', '#' + (Number(word.dataset.word) * 64).toString(16).padStart(6, '0'))
  })
  const { width, colors } = letters
  for (const [i, pixel] of colors.entries()) {
    if (pixel >>> 24 !== 255) continue
    const number = ((pixel & 255) << 16 | (pixel & 0xff00) | (pixel >> 16) & 255) / 64
    const word = words[number - 1]
    if (!word || isOnLine((i % width) / 2, Math.floor(i / width) / 2)) continue
    for (const by of [0, -2, 2, -2 * width, 2 * width]) {
      const color = bare.colors[i + by] & 0xffffff
      word.behind.set(color, (word.behind.get(color) ?? 0) + 1)
      word.all++
    }
  }
  return words
}

/** Says which words can't be read against what is behind them. A few stray pixels at the edge of a line don't count. */
function faintWords(words) {
  return words.flatMap(({ word, behind, all }) => {
    if (!all) return [[nameOf(word), `“${word.textContent}” isn’t drawn`]]
    const ink = colorOf(getComputedStyle(word).fill)
    const faint = [...behind].filter(([color]) => contrastOf(ink, color) < 4.5)
    if (faint.reduce((sum, [, count]) => sum + count, 0) <= all * 0.02) return []
    const [worst] = faint.reduce((a, b) => b[1] > a[1] ? b : a)
    const contrast = contrastOf(ink, worst).toFixed(2)
    return [[nameOf(word), `“${word.textContent}” is ${contrast}:1, ${hexOf(ink)} on ${hexOf(worst)}`]]
  })
}

/** Finds words, marks and parts that something else is on top of. */
function coveredIn(svg, isMap) {
  const problems = []
  const top = (x, y) => document.elementFromPoint(x, y)
  for (const text of svg.querySelectorAll('text')) {
    const { left, width, top: y, height } = text.getBoundingClientRect()
    if ([0.1, 0.5, 0.9].some((share) => !text.contains(top(left + width * share, y + height / 2))))
      problems.push([nameOf(text), `something covers “${text.textContent}”`])
  }
  for (const mark of svg.querySelectorAll('[data-terminal] :is(path, circle)')) {
    const { x, y, width, height } = mark.getBBox()
    const middle = getComputedStyle(mark).fill === 'none'
      ? mark.getPointAtLength(mark.getTotalLength() / 4) : new DOMPoint(x + width / 2, y + height / 2)
    const at = middle.matrixTransform(mark.getScreenCTM())
    if (!mark.closest('[data-terminal]').contains(top(at.x, at.y)))
      problems.push([nameOf(mark), 'something covers its end'])
  }
  for (const face of isMap ? svg.querySelectorAll('[data-node] .face') : []) {
    const { left, top: y, width, height } = face.getBoundingClientRect()
    const part = face.closest('[data-node]')
    // The arrow that ends on a bar where states meet can be wider than the bar.
    const isBar = Math.min(width, height) < 10
    const isClear = (element) => part.contains(element) || (isBar && element?.closest('[data-terminal]'))
    if ([[0.5, 0.5], [0.3, 0.3], [0.7, 0.7]].some(([a, b]) => !isClear(top(left + width * a, y + height * b))))
      problems.push([nameOf(part), 'something covers it'])
  }
  return problems
}

/** Reads the colors at a spot row by row, for comparing two of them later. `isUpright` reads it column by column. */
function patchOf(shot, { x, y, w, h, isUpright = false }) {
  const colors = []
  for (let row = 0; row < h; row += 0.5) for (let column = 0; column < w; column += 0.5)
    colors.push((isUpright ? shot.at(x + row, y + column) : shot.at(x + column, y + row)) ?? shot.at(0, 0))
  return colors
}

/** The sample at the start of each entry of a legend, without its words. */
function samplesIn(svg, shot) {
  return [...svg.querySelectorAll('[data-legend] > g')].map((entry) => {
    const { e: x, f: y } = entry.getScreenCTM()
    const words = [...entry.querySelectorAll('text')].filter((text) =>
      Number(text.getAttribute('x')) >= 20 && !text.hasAttribute('text-anchor'))
    const room = Math.min(38, Math.min(...words.map((text) => Number(text.getAttribute('x')))) - 2)
    const colors = patchOf(shot, { x: x - 3, y: y - 4, w: 41, h: 30 })
    const paper = shot.at(0, 0)
    return {
      name: words.map((text) => text.textContent).join(' '),
      patch: colors.map((color, i) => (i % 82) / 2 < room + 3 ? color : paper),
    }
  })
}

/** Measures one drawing in a theme, with the same one in Relay's own look under it. */
export async function measure({ theme, usual, links, mine, spots, slack, isMap, isStill }) {
  const pair = document.querySelector('#pair')
  pair.innerHTML = usual + theme
  const [own, svg] = pair.children
  const boxes = [...own.querySelectorAll('text')].map((text) => text.getBoundingClientRect())
  const bare = await photograph(svg, (copy) => {
    for (const word of copy.querySelectorAll('text, tspan')) word.setAttribute('fill', 'none')
  })
  const groups = [...own.querySelectorAll('[data-group] > rect, [data-group] > .shell > rect')]
    .map((line) => line.getBoundingClientRect())
  const words = await behindWords(svg, bare, groups)
  // The band of color under a line of a chart has the line itself to be seen by.
  const lines = [...own.querySelectorAll('[data-stroke]:not(text, g.face [data-stroke=own])')].filter((line) =>
    line.getTotalLength && !/hatch|quiet|paper/i.test(line.dataset.stroke) &&
    Number(line.getAttribute('stroke-width') ?? 1) >= 1)
  const samples = svg.querySelector('[data-legend]') ? samplesIn(svg, await photograph(svg)) : []
  const place = movedIn(svg, own, slack)
  const ends = links ? looseEnds(svg, own, bare, links) : []
  const covered = coveredIn(svg, isMap)
  const weights = Object.fromEntries([...svg.querySelectorAll('[data-route] path')].map((path) =>
    [nameOf(path), Number(path.getAttribute('stroke-width'))]))
  // What is on top of a line is a question about Relay's own drawing.
  svg.style.display = 'none'
  const mineIn = (id) => own.querySelector(`[data-node="${CSS.escape(id)}"] .face`)
  const painted = mine.filter(({ id }) => mineIn(id))
  const said = {
    place, ends, covered, words: faintWords(words),
    lines: lines.flatMap((line) => {
      const share = visible(line, bare, boxes)
      const seen = `only ${Math.round(share * 100)}% of a line can be seen (${line.dataset.stroke})`
      return isSeen(line, share) ? [] : [[nameOf(line), seen]]
    }),
    mine: painted.flatMap(({ id, fill, line }) => {
      const [flat, ink] = [colorOf(fill), colorOf(line)]
      const spotted = words.filter(({ word }) => isStill && nameOf(word) === id && !word.closest('[data-legend]'))
        .filter(({ behind, all }) => (behind.get(flat) ?? 0) < all * 0.99)
        .map(({ word }) => [id, `“${word.textContent}” isn’t on the author’s flat ${fill}`])
      const points = along(mineIn(id), 6)
      const drawn = points.filter(({ x, y, across: [dx, dy] }) =>
        [-3, -2, -1, -0.5, 0, 0.5, 1, 2, 3].some((by) => bare.at(x + dx * by, y + dy * by) === ink))
      return drawn.length >= points.length * 0.7 ? spotted
        : [...spotted, [id, `the author’s line ${line} isn’t around it`]]
    }),
    ids: [...svg.querySelectorAll('[id]:not(#relay-title, #relay-desc)')]
      .map(({ id }) => ['the drawing', `a new ID, ${id}`]),
  }
  const patches = Object.fromEntries(Object.entries(spots).map(([name, spot]) => [name, patchOf(bare, spot)]))
  return { said, weights, samples, patches }
}

/** Shows a page's figure as a reader with forced colors or a printer gets it. */
export async function measureFigure({ picture, inParts }) {
  const main = document.querySelector('main')
  const drawings = [...main.querySelectorAll('.relay-map svg')].filter((svg) =>
    svg.clientWidth && svg.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
  // With nothing drawn there is nothing to measure, so say so.
  const problems = drawings.length ? [] : [['the drawing', 'it can’t be seen']]
  if (inParts) for (const text of drawings.flatMap((svg) => [...svg.querySelectorAll('[data-node] text')])) {
    const part = text.closest('[data-node]')
    const face = part.querySelector('.face')
    // A bar where states meet has its words beside it, and the face of a chart is the whole drawing.
    if (!face || face.tagName === 'g' || face.getBBox().width < 40) continue
    const [inner, outer] = [text.getBoundingClientRect(), face.getBoundingClientRect()]
    if (inner.left < outer.left - 1 || inner.right > outer.right + 1 ||
      inner.top < outer.top - 1 || inner.bottom > outer.bottom + 1)
      problems.push([nameOf(text), `“${text.textContent}” is outside its part`])
  }
  if (picture) {
    const image = new Image()
    image.src = 'data:image/png;base64,' + picture
    await image.decode()
    const shot = pixelsOf(image, image.naturalWidth, image.naturalHeight)
    // A wide drawing scrolls on a phone, and only what is in the window can be seen.
    const shown = main.querySelector('.relay-map').getBoundingClientRect()
    const inWindow = { ...shot, at: (x, y) => x > shown.left + 4 && x < shown.right - 4 ? shot.at(x, y) : undefined }
    const words = [...main.querySelectorAll('.relay-map text')].map((text) => text.getBoundingClientRect())
    const lines = drawings.flatMap((svg) => [
      ...svg.querySelectorAll('[data-node] .face:not(g), [data-route] path'),
      ...[...svg.querySelectorAll('[data-group]')]
        .map((group) => group.querySelector('.face') ?? group.querySelector('rect')),
    ]).filter(Boolean)
    for (const line of lines) {
      // The face of a task is its whole row, which has no outline.
      if (line.closest('[data-task]') || line.matches('.face[fill=none]:not([stroke]):not(.shell *)')) continue
      const share = visible(line, inWindow, words)
      const outline = line.parentElement.querySelector(':scope > [stroke-dasharray]:not([stroke-dasharray^="0 "])') ?? line
      if (!isSeen(outline, share))
        problems.push([nameOf(line), `only ${Math.round(share * 100)}% of its line can be seen`])
    }
  }
  return problems
}

/** Plays a figure to its end step by step, and back again. Returns the markup of its map at each step, both ways. */
export async function walk(html, times) {
  const main = document.querySelector('main')
  main.innerHTML = html
  const loaded = await relay.loadPlayers(main)
  const mounted = relay.mount(main.querySelector('figure'))
  if (!loaded.ok || !mounted.ok) throw new Error(JSON.stringify([loaded, mounted]))
  const at = (time) => {
    const went = mounted.value.seek(time)
    if (!went.ok) throw new Error(JSON.stringify(went.diagnostics))
    return main.querySelector('.relay-map').innerHTML
  }
  const there = times.map(at)
  const back = times.toReversed().map(at).toReversed()
  mounted.value.destroy()
  return { there, back }
}

/** What `measure` and the others use. */
export const inPage = [nameOf, photograph, pixelsOf, luminance, contrastOf, colorOf, `const hexOf = ${hexOf}`, along,
  isUnder, visible, isSeen, placesIn, movedIn, looseEnds, behindWords, faintWords, coveredIn, patchOf, samplesIn]
