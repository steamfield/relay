// Development parser for the plain-flowchart subset used by the fixtures.
// Spike-only: it reads topology, groups, labels and the %%@kind/%%@subtitle/%%@rows
// annotations. Story commands are ignored. Not a candidate for RFC 003.
import { createHash } from "node:crypto";

export const sha256 = (s) => createHash("sha256").update(s).digest("hex");

export function fences(markdown) {
  const out = [];
  const re = /^```mermaid\n([\s\S]*?)^```/gm;
  let m;
  while ((m = re.exec(markdown))) out.push(m[1]);
  return out;
}

const SHAPES = [
  [/^\[\((.*)\)\]$/, "store"],
  [/^\[(.*)\]$/, "rect"],
  [/^\((.*)\)$/, "round"],
  [/^\{(.*)\}$/, "decision"],
];
const NODE = /^([A-Za-z_][\w]*)(\[\(.*?\)\]|\[.*?\]|\(.*?\)|\{.*?\})?$/;
const ARROW = /\s*(==>|-\.->|-->)(?:\|([^|]*)\|)?\s*/;

export function parseFlowchart(src) {
  const g = { direction: "TB", nodes: new Map(), edges: [], groups: [] };
  const stack = [];
  const touch = (tok) => {
    const m = NODE.exec(tok.trim());
    if (!m) throw new Error(`bad node token: ${tok}`);
    const [, id, shapeTok] = m;
    let n = g.nodes.get(id);
    if (!n) {
      n = { id, label: id, shape: "rect", kind: null, subtitle: null, group: null };
      g.nodes.set(id, n);
    }
    if (shapeTok) {
      for (const [re, shape] of SHAPES) {
        const s = re.exec(shapeTok);
        if (s) { n.label = s[1]; n.shape = shape; break; }
      }
    }
    if (stack.length && n.group === null) n.group = stack.at(-1).id;
    return id;
  };
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    let m;
    if ((m = /^(?:flowchart|graph)\s+(TB|TD|LR|BT|RL)/.exec(line))) {
      g.direction = m[1] === "TD" ? "TB" : m[1];
    } else if ((m = /^subgraph\s+(\w+)(?:\[(.*)\])?/.exec(line))) {
      const grp = { id: m[1], label: m[2] ?? m[1], members: [] };
      g.groups.push(grp);
      stack.push(grp);
    } else if (line === "end") {
      stack.pop();
    } else if ((m = /^%%@kind\s+(\w+)\s+(\w+)/.exec(line))) {
      g.nodes.get(m[1]).kind = m[2];
    } else if ((m = /^%%@subtitle\s+(\w+)\s+"(.*)"/.exec(line))) {
      g.nodes.get(m[1]).subtitle = m[2];
    } else if ((m = /^%%@rows\s+(.*)/.exec(line))) {
      g.rows = m[1].split(/\s+/);
    } else if (line.startsWith("%%")) {
      continue;
    } else {
      const parts = line.split(ARROW);
      if (parts.length === 1) { touch(parts[0]); continue; }
      // parts: [node, arrow, label, node, arrow, label, node ...]
      let from = touch(parts[0]);
      for (let i = 1; i < parts.length; i += 3) {
        const arrow = parts[i];
        const to = touch(parts[i + 2]);
        g.edges.push({
          id: `e${g.edges.length}`,
          from, to,
          style: arrow === "==>" ? "thick" : arrow === "-.->" ? "dotted" : "plain",
          label: parts[i + 1] ?? null,
        });
        from = to;
      }
    }
  }
  for (const n of g.nodes.values()) if (n.group) g.groups.find((x) => x.id === n.group).members.push(n.id);
  return g;
}
