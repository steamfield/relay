// ELK Layered adapter. Input: parsed graph + provisional sizes + a rule set.
// Output: normalized absolute geometry shared with the Dagre adapter.
import ELK from "elkjs/lib/elk.bundled.js";
import { TOKENS as T, headingWidth, labelBox } from "../measure.mjs";

const elk = new ELK();
const DIR = { TB: "DOWN", LR: "RIGHT", BT: "UP", RL: "LEFT" };
const SIDE = { TB: ["SOUTH", "NORTH"], LR: ["EAST", "WEST"] };

// Relay port policy (rule "ports"): static, unlabeled, plain or thick edges leaving
// the same source with the same style share one source port, so ELK can draw a
// trunk. Dotted, labeled and reverse-direction edges keep their own ports.
export function portPlan(g) {
  const pairs = new Set(g.edges.map((e) => `${e.from}>${e.to}`));
  const plan = new Map();
  for (const e of g.edges) {
    const reverse = pairs.has(`${e.to}>${e.from}`);
    const shareable = e.style !== "dotted" && !e.label && !reverse;
    plan.set(e.id, {
      src: shareable ? `${e.from}__out_${e.style}` : `${e.from}__out_${e.id}`,
      dst: `${e.to}__in_${e.id}`,
    });
  }
  return plan;
}

// Rule "stack": the operation ELK lacks. ELK's layer bound cannot split a visual row
// made of group members or edge-free siblings. Relay lays out once, finds rows with
// more than R nodes, and adds invisible ordering edges (row[i] -> row[i+R]) so ELK
// puts them in later layers. Invisible edges are removed from the output.
export async function layoutElk(g, sizes, rules = {}) {
  if (!rules.stack) return layoutElkOnce(g, sizes, rules, []);
  const t0 = performance.now();
  const dir = rules.direction ?? g.direction;
  const extra = [];
  let res;
  for (let pass = 0; pass < 6; pass++) {
    res = await layoutElkOnce(g, sizes, rules, extra);
    const rows = new Map();
    for (const [id, r] of Object.entries(res.nodes)) {
      const k = dir === "LR" ? Math.round((r.x + r.width / 2) / 8) : Math.round((r.y + r.height / 2) / 8);
      rows.set(k, [...(rows.get(k) ?? []), id]);
    }
    const crowded = [...rows.values()].filter((r) => r.length > rules.stack);
    if (!crowded.length) break;
    for (const row of crowded) {
      row.sort((a, b) => (dir === "LR" ? res.nodes[a].y - res.nodes[b].y : res.nodes[a].x - res.nodes[b].x));
      for (let i = 0; i + rules.stack < row.length; i++) extra.push({ from: row[i], to: row[i + rules.stack] });
    }
  }
  return { ...res, ms: performance.now() - t0, invisibleEdges: extra.length };
}

async function layoutElkOnce(g, sizes, rules, extra) {
  const dir = rules.direction ?? g.direction;
  const opts = {
    "elk.algorithm": "layered",
    "elk.direction": DIR[dir],
    "elk.hierarchyHandling": "INCLUDE_CHILDREN",
    "elk.edgeRouting": "ORTHOGONAL",
    "elk.randomSeed": "1",
  };
  if (rules.crossings) {
    Object.assign(opts, {
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.thoroughness": "40",
      "elk.layered.crossingMinimization.greedySwitch.type": "TWO_SIDED",
      "elk.layered.crossingMinimization.greedySwitchHierarchical.type": "TWO_SIDED",
    });
  }
  if (rules.modelOrder) opts["elk.layered.considerModelOrder.strategy"] = "NODES_AND_EDGES";
  if (rules.layerBound) {
    Object.assign(opts, {
      "elk.layered.layering.strategy": "COFFMAN_GRAHAM",
      "elk.layered.layering.coffmanGraham.layerBound": String(rules.layerBound),
    });
  }
  if (rules.minWidth) {
    Object.assign(opts, {
      "elk.layered.layering.strategy": "MIN_WIDTH",
      "elk.layered.layering.minWidth.upperBoundOnWidth": String(rules.minWidth),
    });
  }
  if (rules.placement) {
    Object.assign(opts, {
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.layered.layering.nodePromotion.strategy": "NIKOLOV",
    });
  }
  if (rules.spacing) {
    Object.assign(opts, {
      "elk.spacing.nodeNode": "32",
      "elk.layered.spacing.nodeNodeBetweenLayers": "56",
      "elk.spacing.edgeNode": String(T.lane),
      "elk.spacing.edgeEdge": String(T.lane),
      "elk.layered.spacing.edgeNodeBetweenLayers": String(T.arrow + T.terminalAir + 8),
      "elk.layered.spacing.edgeEdgeBetweenLayers": String(T.lane),
      "elk.spacing.portPort": "16",
    });
  }
  if (rules.mergeEdges) opts["elk.layered.mergeEdges"] = "true";
  if (rules.wrap) {
    Object.assign(opts, {
      "elk.layered.wrapping.strategy": "MULTI_EDGE",
      "elk.aspectRatio": String(rules.wrap),
    });
  }

  const plan = rules.ports ? portPlan(g) : null;
  const [outSide, inSide] = SIDE[dir] ?? SIDE.TB;
  const mkNode = (n) => {
    const node = { id: n.id, width: sizes[n.id].width, height: sizes[n.id].height };
    if (plan) {
      const ports = new Map();
      for (const e of g.edges) {
        const p = plan.get(e.id);
        if (e.from === n.id) ports.set(p.src, outSide);
        if (e.to === n.id) ports.set(p.dst, inSide);
      }
      node.ports = [...ports].map(([id, side]) => ({ id, width: 1, height: 1, layoutOptions: { "elk.port.side": side } }));
      node.layoutOptions = { "elk.portConstraints": "FIXED_SIDE" };
    }
    return node;
  };
  const padTop = rules.spacing ? T.groupHeading / 2 + T.groupClearance + T.groupHeading : 20;
  const children = [];
  for (const grp of g.groups) {
    children.push({
      id: grp.id,
      layoutOptions: { "elk.padding": `[top=${padTop},left=${T.groupInset},bottom=${T.groupInset},right=${T.groupInset}]` },
      children: grp.members.map((id) => mkNode(g.nodes.get(id))),
    });
  }
  for (const n of g.nodes.values()) if (!n.group) children.push(mkNode(n));
  const edges = g.edges.map((e) => ({
    id: e.id,
    sources: [plan ? plan.get(e.id).src : e.from],
    targets: [plan ? plan.get(e.id).dst : e.to],
    labels: e.label ? [{ text: e.label, ...labelBox(e.label) }] : [],
  }));
  extra.forEach((x, i) => edges.push({ id: `inv${i}`, sources: [x.from], targets: [x.to], invisible: true }));
  const graph = { id: "root", layoutOptions: opts, children, edges };

  const t0 = performance.now();
  const out = await elk.layout(graph);
  const ms = performance.now() - t0;

  const abs = new Map([["root", { x: 0, y: 0 }]]);
  const nodes = {}, groups = {};
  const walk = (parent, ox, oy) => {
    for (const c of parent.children ?? []) {
      const x = ox + c.x, y = oy + c.y;
      abs.set(c.id, { x, y });
      if (c.children) {
        const grp = g.groups.find((q) => q.id === c.id);
        groups[c.id] = { x, y, width: c.width, height: c.height, label: grp.label,
          heading: { x: x + T.groupInset, y: y - T.groupHeading / 2, width: headingWidth(grp.label), height: T.groupHeading } };
        walk(c, x, y);
      } else nodes[c.id] = { x, y, width: c.width, height: c.height };
    }
  };
  walk(out, 0, 0);
  const edgesOut = out.edges.filter((e) => !e.id.startsWith("inv")).map((e) => {
    const src = g.edges.find((q) => q.id === e.id);
    const o = abs.get(e.container ?? "root") ?? { x: 0, y: 0 };
    const pts = [];
    for (const s of e.sections ?? []) {
      const seq = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint];
      for (const p of seq) pts.push({ x: p.x + o.x, y: p.y + o.y });
    }
    const lbl = e.labels?.[0];
    return { ...src, points: pts,
      labelBox: lbl ? { x: lbl.x + o.x, y: lbl.y + o.y, width: lbl.width, height: lbl.height } : null };
  });
  return { engine: "elk", direction: dir, ms, width: out.width, height: out.height, nodes, groups, edges: edgesOut };
}
