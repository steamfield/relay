// Reproducible geometry scoring. All checks are pure functions of the normalized
// geometry plus the parsed graph, so both engines are scored identically.
import { TOKENS as T } from "./measure.mjs";

const EPS = 0.5;
const segs = (pts) => pts.slice(1).map((p, i) => [pts[i], p]);
const len = ([a, b]) => Math.hypot(b.x - a.x, b.y - a.y);
const inflate = (r, d) => ({ x: r.x - d, y: r.y - d, width: r.width + 2 * d, height: r.height + 2 * d });
const rectsOverlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const center = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function cross(o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }
// Proper intersection (interiors cross), or collinear overlap with positive length.
export function segIntersect([p1, p2], [p3, p4]) {
  const d1 = cross(p3, p4, p1), d2 = cross(p3, p4, p2), d3 = cross(p1, p2, p3), d4 = cross(p1, p2, p4);
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    const t = d1 / (d1 - d2);
    return { kind: "cross", at: { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) } };
  }
  if (Math.abs(d1) <= EPS && Math.abs(d2) <= EPS) {
    const horiz = Math.abs(p1.y - p2.y) <= Math.abs(p1.x - p2.x);
    const k = horiz ? "x" : "y";
    const lo = Math.max(Math.min(p1[k], p2[k]), Math.min(p3[k], p4[k]));
    const hi = Math.min(Math.max(p1[k], p2[k]), Math.max(p3[k], p4[k]));
    if (hi - lo > 2) return { kind: "overlap", length: hi - lo, at: horiz ? { x: (lo + hi) / 2, y: p1.y } : { x: p1.x, y: (lo + hi) / 2 } };
  }
  return null;
}
// Segment passes through the interior of rectangle r (Liang-Barsky clip).
export function segHitsRect([a, b], r) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  const P = [-dx, dx, -dy, dy], Q = [a.x - r.x, r.x + r.width - a.x, a.y - r.y, r.y + r.height - a.y];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(P[i]) < 1e-9) { if (Q[i] < 0) return false; continue; }
    const t = Q[i] / P[i];
    if (P[i] < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return (t1 - t0) * Math.hypot(dx, dy) > 1;
}
const onBoundary = (p, r, tol = 2) =>
  p.x >= r.x - tol && p.x <= r.x + r.width + tol && p.y >= r.y - tol && p.y <= r.y + r.height + tol &&
  (Math.abs(p.x - r.x) <= tol || Math.abs(p.x - r.x - r.width) <= tol || Math.abs(p.y - r.y) <= tol || Math.abs(p.y - r.y - r.height) <= tol);

export function score(g, geo, { viewports = [1120, 720, 360, 320] } = {}) {
  const issues = [];
  const note = (type, detail) => issues.push({ type, ...detail });
  const ids = [...g.nodes.keys()];
  const shrunk = Object.fromEntries(ids.map((id) => [id, inflate(geo.nodes[id], -2)]));

  // 1. Edge preservation and terminals.
  let lost = 0, badTerminal = 0, shortTerminal = 0;
  const byId = new Map(geo.edges.map((e) => [e.id, e]));
  for (const e of g.edges) {
    const o = byId.get(e.id);
    if (!o || o.points.length < 2) { lost++; note("lost-edge", { edge: e.id }); continue; }
    const first = o.points[0], last = o.points.at(-1);
    if (!onBoundary(first, geo.nodes[e.from]) || !onBoundary(last, geo.nodes[e.to])) { badTerminal++; note("detached-terminal", { edge: e.id }); }
    if (len(segs(o.points).at(-1)) < T.arrow + T.terminalAir) { shortTerminal++; note("short-terminal", { edge: e.id }); }
  }
  const present = geo.edges.filter((e) => e.points.length >= 2);

  // 2. Crossings vs joins; collinear overlaps between unrelated edges.
  let crossings = 0, joins = 0, overlaps = 0;
  for (let i = 0; i < present.length; i++) for (let j = i + 1; j < present.length; j++) {
    const a = present[i], b = present[j];
    const shared = [a.from, a.to].filter((n) => n === b.from || n === b.to);
    for (const sa of segs(a.points)) for (const sb of segs(b.points)) {
      const hit = segIntersect(sa, sb);
      if (!hit) continue;
      const nearShared = shared.some((n) => {
        const r = inflate(geo.nodes[n], 40);
        return hit.at.x >= r.x && hit.at.x <= r.x + r.width && hit.at.y >= r.y && hit.at.y <= r.y + r.height;
      });
      if (hit.kind === "overlap") {
        const sameStyle = a.style === b.style && !a.label && !b.label;
        const trunk = shared.length && sameStyle && (a.from === b.from || a.to === b.to);
        if (trunk) joins++; else { overlaps++; note("overlap", { edges: [a.id, b.id], length: Math.round(hit.length), at: hit.at }); }
      } else if (nearShared) joins++;
      else { crossings++; note("crossing", { edges: [a.id, b.id], at: hit.at }); }
    }
  }

  // 3. Routes through unrelated nodes, group headings and label boxes.
  let throughNode = 0, throughHeading = 0, ridesBorder = 0, diagonal = 0, bends = 0, pathLength = 0;
  for (const e of present) {
    const ss = segs(e.points);
    bends += Math.max(0, e.points.length - 2);
    for (const s of ss) {
      pathLength += len(s);
      if (Math.abs(s[0].x - s[1].x) > EPS && Math.abs(s[0].y - s[1].y) > EPS) diagonal++;
      for (const id of ids) if (id !== e.from && id !== e.to && segHitsRect(s, shrunk[id])) { throughNode++; note("route-through-node", { edge: e.id, node: id }); }
      for (const [gid, grp] of Object.entries(geo.groups)) {
        if (segHitsRect(s, grp.heading)) { throughHeading++; note("route-through-heading", { edge: e.id, group: gid }); }
        const horiz = Math.abs(s[0].y - s[1].y) <= EPS, vert = Math.abs(s[0].x - s[1].x) <= EPS;
        const near = (v, w) => Math.abs(v - w) < 4;
        const span = (a, b, lo, hi) => Math.min(Math.max(a, b), hi) - Math.max(Math.min(a, b), lo);
        const rides = (horiz && (near(s[0].y, grp.y) || near(s[0].y, grp.y + grp.height)) && span(s[0].x, s[1].x, grp.x, grp.x + grp.width) > 16) ||
          (vert && (near(s[0].x, grp.x) || near(s[0].x, grp.x + grp.width)) && span(s[0].y, s[1].y, grp.y, grp.y + grp.height) > 16);
        if (rides) { ridesBorder++; note("rides-group-border", { edge: e.id, group: gid }); }
      }
    }
  }
  // 4. Node overlap, clearance, group integrity, heading clearance.
  let nodeOverlap = 0, tightClearance = 0, groupBreach = 0, headingHit = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = geo.nodes[ids[i]], b = geo.nodes[ids[j]];
    if (rectsOverlap(a, b)) { nodeOverlap++; note("node-overlap", { nodes: [ids[i], ids[j]] }); }
    else if (rectsOverlap(inflate(a, 8), b)) tightClearance++;
  }
  for (const grp of g.groups) {
    const box = geo.groups[grp.id];
    for (const id of ids) {
      const r = geo.nodes[id];
      const inside = r.x >= box.x - EPS && r.y >= box.y - EPS && r.x + r.width <= box.x + box.width + EPS && r.y + r.height <= box.y + box.height + EPS;
      const member = grp.members.includes(id);
      if (member && !inside) { groupBreach++; note("member-outside-group", { node: id, group: grp.id }); }
      if (!member && rectsOverlap(r, box)) { groupBreach++; note("stranger-inside-group", { node: id, group: grp.id }); }
      if (rectsOverlap(inflate(r, 4), box.heading)) { headingHit++; note("node-on-heading", { node: id, group: grp.id }); }
    }
  }
  // 5. Route labels.
  let labelHit = 0, labelDetached = 0;
  const distToRect = (p, r) => Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.width), Math.max(r.y - p.y, 0, p.y - r.y - r.height));
  for (const e of present) if (e.labelBox) {
    // A label must sit within one lane (12 px) of its own route; sample the route every 4 px.
    let best = Infinity;
    for (const [a, b] of segs(e.points)) { const n = Math.max(1, Math.ceil(len([a, b]) / 4)); for (let k = 0; k <= n; k++) best = Math.min(best, distToRect({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }, e.labelBox)); }
    if (best > T.lane) { labelDetached++; note("label-detached", { edge: e.id, distance: Math.round(best) }); }
    for (const id of ids) if (rectsOverlap(e.labelBox, geo.nodes[id])) { labelHit++; note("label-on-node", { edge: e.id, node: id }); }
    for (const f of present) if (f !== e) for (const s of segs(f.points)) if (segHitsRect(s, e.labelBox)) { labelHit++; note("label-on-route", { edge: e.id, other: f.id }); }
  }
  // 6. Placement rules from the RFC.
  const rows = new Map();
  for (const id of ids) {
    const c = center(geo.nodes[id]);
    const key = (geo.direction ?? g.direction) === "LR" ? Math.round(c.x / 8) : Math.round(c.y / 8);
    rows.set(key, [...(rows.get(key) ?? []), id]);
  }
  const maxRow = Math.max(...[...rows.values()].map((r) => r.length));
  const singleWriter = [];
  for (const id of ids) {
    const n = g.nodes.get(id);
    const writers = g.edges.filter((e) => e.to === id && e.style !== "dotted").map((e) => e.from);
    if (n.shape === "store" && writers.length === 1) {
      const a = center(geo.nodes[writers[0]]), b = center(geo.nodes[id]);
      singleWriter.push({ store: id, writer: writers[0], dx: Math.round(Math.abs(a.x - b.x)), dist: Math.round(Math.hypot(a.x - b.x, a.y - b.y)) });
    }
  }
  const near = (x, y) => (g.nodes.has(x) && g.nodes.has(y)) ? Math.round(Math.hypot(center(geo.nodes[x]).x - center(geo.nodes[y]).x, center(geo.nodes[x]).y - center(geo.nodes[y]).y)) : null;
  // 7. Fit: uniform scale into the column; smallest text is 13 px, floor 12 px.
  const fit = Object.fromEntries(viewports.map((v) => {
    const avail = v - 32, scale = Math.min(1, avail / geo.width);
    return [v, { scale: +scale.toFixed(3), minTextPx: +(T.minText * scale).toFixed(1), pass: T.minText * scale >= 12 }];
  }));

  const summary = {
    edgesExpected: g.edges.length, edgesLost: lost, detachedTerminals: badTerminal, shortTerminals: shortTerminal,
    crossings, joins, overlaps, routeThroughNode: throughNode, routeThroughHeading: throughHeading,
    ridesGroupBorder: ridesBorder, diagonalSegments: diagonal, bends, pathLength: Math.round(pathLength),
    nodeOverlap, tightClearance, groupBreach, nodeOnHeading: headingHit, labelCollisions: labelHit, labelDetached,
    width: Math.round(geo.width), height: Math.round(geo.height), maxRow,
    meanSingleWriterDist: singleWriter.length ? Math.round(singleWriter.reduce((s, x) => s + x.dist, 0) / singleWriter.length) : null,
    reportsToReplica: near("reports", "replica"),
    fit,
  };
  // Hard failures from the RFC decision rule (fixture coordinates are impossible by construction).
  summary.hardFail = lost > 0 || badTerminal > 0 || nodeOverlap > 0;
  summary.defects = crossings + overlaps + throughNode + throughHeading + ridesBorder + groupBreach + headingHit + labelHit + labelDetached + shortTerminal;
  return { summary, singleWriter, rows: [...rows.values()].filter((r) => r.length > 1), issues };
}
