// Dagre adapter producing the same normalized geometry as the ELK adapter.
import dagre from "@dagrejs/dagre";
import { TOKENS as T, headingWidth, labelBox } from "../measure.mjs";

// Rule "splitRanks": Relay-owned rank splitting (Dagre has no layer bound). Lay out
// once, then for any row with more than K nodes push every other node (by x) one
// rank down by raising minlen on its incoming edges, and lay out again.
export function layoutDagre(g, sizes, rules = {}) {
  if (!rules.splitRanks) return layoutDagreOnce(g, sizes, rules, new Map());
  const t0 = performance.now();
  const minlen = new Map();
  let res;
  for (let pass = 0; pass < 4; pass++) {
    res = layoutDagreOnce(g, sizes, rules, minlen);
    const rows = new Map();
    for (const [id, r] of Object.entries(res.nodes)) {
      const k = (rules.direction ?? g.direction) === "LR" ? Math.round((r.x + r.width / 2) / 8) : Math.round((r.y + r.height / 2) / 8);
      rows.set(k, [...(rows.get(k) ?? []), id]);
    }
    const crowded = [...rows.values()].filter((r) => r.length > rules.splitRanks);
    if (!crowded.length) break;
    for (const row of crowded) {
      row.sort((a, b) => res.nodes[a].x - res.nodes[b].x);
      row.forEach((id, i) => { if (i % 2) for (const e of g.edges) if (e.to === id) minlen.set(e.id, (minlen.get(e.id) ?? 1) + 1); });
    }
  }
  return { ...res, ms: performance.now() - t0 };
}

function layoutDagreOnce(g, sizes, rules, minlen) {
  const G = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  G.setGraph({
    rankdir: rules.direction ?? g.direction,
    ranker: rules.ranker ?? "network-simplex",
    nodesep: rules.spacing ? 32 : 50,
    ranksep: rules.spacing ? 56 : 50,
    edgesep: rules.spacing ? T.lane : 10,
    marginx: 0, marginy: 0,
  });
  G.setDefaultEdgeLabel(() => ({}));
  for (const grp of g.groups) G.setNode(grp.id, { label: grp.label, clusterLabelPos: "top" });
  for (const n of g.nodes.values()) {
    G.setNode(n.id, { width: sizes[n.id].width, height: sizes[n.id].height });
    if (n.group) G.setParent(n.id, n.group);
  }
  // Rule "headingSpacer": Dagre clusters reserve no title space, so Relay inserts an
  // invisible spacer node per group with an edge to every member that has no
  // in-group predecessor. This is Relay-owned correction code.
  if (rules.headingSpacer) {
    for (const grp of g.groups) {
      const sid = `${grp.id}__heading`;
      G.setNode(sid, { width: headingWidth(grp.label), height: 1, spacer: true });
      G.setParent(sid, grp.id);
      for (const m of grp.members) {
        const internalPred = g.edges.some((e) => e.to === m && grp.members.includes(e.from));
        if (!internalPred) G.setEdge(sid, m, { minlen: 1, weight: 0 }, `${sid}>${m}`);
      }
    }
  }
  for (const e of g.edges) {
    const l = e.label ? labelBox(e.label) : { width: 0, height: 0 };
    G.setEdge(e.from, e.to, { ...l, labelpos: "c", minlen: minlen.get(e.id) ?? 1 }, e.id);
  }
  const t0 = performance.now();
  dagre.layout(G);
  const ms = performance.now() - t0;

  const nodes = {}, groups = {};
  for (const n of g.nodes.values()) {
    const v = G.node(n.id);
    nodes[n.id] = { x: v.x - v.width / 2, y: v.y - v.height / 2, width: v.width, height: v.height };
  }
  for (const grp of g.groups) {
    const v = G.node(grp.id);
    const x = v.x - v.width / 2, y = v.y - v.height / 2;
    groups[grp.id] = { x, y, width: v.width, height: v.height, label: grp.label,
      heading: { x: x + T.groupInset, y: y - T.groupHeading / 2, width: headingWidth(grp.label), height: T.groupHeading } };
  }
  const edges = g.edges.map((e) => {
    const v = G.edge({ v: e.from, w: e.to, name: e.id });
    const lb = e.label ? { x: v.x - v.width / 2, y: v.y - v.height / 2, width: v.width, height: v.height } : null;
    return { ...e, points: v.points.map((p) => ({ x: p.x, y: p.y })), labelBox: lb };
  });
  const gg = G.graph();
  let res = { engine: "dagre", direction: rules.direction ?? g.direction, ms, width: gg.width, height: gg.height, nodes, groups, edges };
  if (rules.orthogonal) res = orthogonalize(res, rules.direction ?? g.direction);
  return res;
}

// Rule "orthogonal": Relay-owned replacement of Dagre's spline control points with
// a three-segment elbow between boundary ports (Dagre has no orthogonal router).
// Deliberately naive: it does not avoid obstacles. Its collision count is the point.
export function orthogonalize(res, dir) {
  const t0 = performance.now();
  const vertical = dir === "TB" || dir === "BT";
  const edges = res.edges.map((e) => {
    const a = res.nodes[e.from], b = res.nodes[e.to];
    if (vertical) {
      const down = b.y >= a.y + a.height / 2;
      const p0 = { x: e.points[0].x, y: down ? a.y + a.height : a.y };
      const p3 = { x: e.points.at(-1).x, y: down ? b.y : b.y + b.height };
      const midY = (p0.y + p3.y) / 2;
      const pts = p0.x === p3.x ? [p0, p3] : [p0, { x: p0.x, y: midY }, { x: p3.x, y: midY }, p3];
      return { ...e, points: pts };
    }
    const p0 = { x: a.x + a.width, y: e.points[0].y };
    const p3 = { x: b.x, y: e.points.at(-1).y };
    const midX = (p0.x + p3.x) / 2;
    return { ...e, points: p0.y === p3.y ? [p0, p3] : [p0, { x: midX, y: p0.y }, { x: midX, y: p3.y }, p3] };
  });
  return { ...res, edges, ms: res.ms + (performance.now() - t0) };
}
