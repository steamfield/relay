/** What every finished drawing has to satisfy, whichever test it comes from. */
import assert from 'node:assert/strict'

function bounds(a, b) {
  return Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h)
}

function terminal(box, point, part) {
  const dx = Math.abs((2 * (point.x - box.x)) / box.w - 1)
  const dy = Math.abs((2 * (point.y - box.y)) / box.h - 1)
  if (part?.mark === 'start' || part?.mark === 'end')
    assert.ok(Math.min(dx, dy) === 0, 'off center on ' + box.id)
  const diamond = part?.shape === 'diamond'
  assert.ok(Math.abs((diamond ? dx + dy : Math.max(dx, dy)) - 1) < 1e-8, 'detached from ' + box.id)
}

/** Checks that parts, headings and links stay clear of each other and that each link can be followed. */
export function clear(view, g, labels = []) {
  const boxes = new Map(g.boxes.map((b) => [b.id, b]))
  assert.deepEqual([...boxes.keys()].sort(), view.nodes.map((n) => n.id).sort())
  assert.deepEqual(
    g.groups.map((g) => g.id),
    view.groups.map((g) => g.id),
  )
  const headings = g.groups.map((g) => ({ x: g.headingX, y: g.headingY - 14, w: g.headingWidth, h: 19, id: g.id }))
  // Only a link to or from a region's contents can cross its outline.
  const regions = view.groups.flatMap((group, i) => {
    if (!group.region) return []
    const members = new Set([group.id])
    for (const id of members)
      for (const child of view.groups) if (child.parent === id) members.add(child.id)
    for (const part of view.nodes) if (members.has(part.group)) members.add(part.id)
    return [{ outline: g.groups[i], members }]
  })
  for (const b of g.boxes) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= g.width && b.y + b.h <= g.height, b.id)
    for (const other of g.boxes) if (other !== b) assert.ok(bounds(b, other) > 0, b.id + ' overlaps ' + other.id)
    for (const { outline: r, members } of regions) {
      const inside = b.x > r.x && b.y > r.y && b.x + b.w < r.x + r.w && b.y + b.h < r.y + r.h
      assert.ok(members.has(b.id) ? inside : bounds(b, r) > 0, b.id + ' misplaced in relation to ' + r.id)
    }
  }
  for (const [i, group] of g.groups.entries()) {
    const h = headings[i]
    assert.ok(h.x >= group.x && h.x + h.w <= group.x + group.w && h.y >= group.y && h.y + h.h <= group.y + group.h)
    for (const member of view.groups[i].nodes) {
      const b = boxes.get(member)
      assert.ok(
        b.x >= group.x && b.x + b.w <= group.x + group.w && b.y >= group.y && b.y + b.h <= group.y + group.h,
      )
      assert.ok(bounds(b, h) >= 8)
    }
  }
  const lanes = [],
    ports = new Set()
  assert.deepEqual(
    g.routes.map((r) => r.key),
    view.edges.map((e) => e.id),
  )
  for (const [i, route] of g.routes.entries()) {
    const { from, to, label } = view.edges[i]
    assert.equal(!!route.label, !!label)
    for (const [id, p] of [
      [from, route.points[0]],
      [to, route.points.at(-1)],
    ]) {
      const outline = boxes.get(id) ?? g.groups.find((group) => group.id === id)
      terminal(outline, p, view.nodes.find((n) => n.id === id))
      assert.ok(!ports.has(p.x + ',' + p.y), 'shared port on ' + route.key)
      ports.add(p.x + ',' + p.y)
    }
    const samples = [0]
    for (const [j, b] of route.points.slice(1).entries()) {
      const a = route.points[j]
      const w = Math.abs(a.x - b.x),
        h = Math.abs(a.y - b.y)
      assert.ok((w === 0) !== (h === 0), 'non-orthogonal or empty segment')
      const line = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w, h }
      for (const { outline, members } of regions)
        if (!members.has(from) && !members.has(to))
          assert.ok(bounds(outline, line) > 0, route.key + ' touches ' + outline.id)
      samples.push(samples[j] + w + h)
      if (j === 0 || j === route.points.length - 2) assert.ok(w + h >= 12, 'no terminal clearance')
      for (const obstacle of [...g.boxes, ...headings]) {
        if ([from, to].includes(obstacle.id)) continue
        assert.ok(bounds(obstacle, line) >= 8, route.key + ' crowds ' + obstacle.id)
      }
      for (const prior of lanes) {
        const sharesY = !h && !prior.h && prior.y === line.y
        const sharesX = !w && !prior.w && prior.x === line.x
        if (sharesY) assert.ok(line.x >= prior.x + prior.w || prior.x >= line.x + w, route.key + ' shares lane')
        if (sharesX) assert.ok(line.y >= prior.y + prior.h || prior.y >= line.y + h, route.key + ' shares lane')
      }
      lanes.push({ ...line, key: route.key })
    }
    assert.deepEqual(route.distances, samples)
  }
  for (const label of labels) {
    for (const obstacle of [...g.boxes, ...headings, ...labels, ...lanes]) {
      if (obstacle === label || (label.onLink && obstacle.key === label.id)) continue
      assert.ok(bounds(label, obstacle) >= 0, label.id + ' text overlaps ' + (obstacle.id ?? obstacle.key))
    }
  }
}
