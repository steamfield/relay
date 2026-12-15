// Probe for the missing operation (row stacking) on several graphs and columns.
// Usage: node src/stack-probe.mjs  -> evidence/001/data/scorecard-stack.md
import { writeFileSync } from "node:fs";
import { load } from "./fixtures.mjs";
import { measureGraph } from "./measure.mjs";
import { layoutElk } from "./engines/elk.mjs";
import { headingSlot } from "./relay-rules.mjs";
import { score } from "./score.mjs";
import { toSvg, toPng } from "./render.mjs";

const BASE = { crossings: true, placement: true, spacing: true, ports: true, headingSlot: true };
export const PROBES = [
  ["platform", "base", 1120, { stack: 4 }],
  ["platform", "base", 720, { stack: 3 }],
  ["platform", "base", 720, { stack: 2 }],
  ["platform", "base", 360, { stack: 1 }],
  ["platform", "translated", 1120, { stack: 3 }],
  ["platform", "translated", 1120, { stack: 2 }],
  ["orders", "base", 360, { stack: 2 }],
  ["orders", "base", 360, { stack: 1 }],
  ["foreman", "base", 360, { stack: 1, direction: "TB" }],
  ["billing", "base", 360, { stack: 1 }],
];
const rows = [];
for (const [fx, variant, v, extra] of PROBES) {
  const f = load(fx, variant);
  const rules = { ...BASE, ...extra };
  let geo = await layoutElk(f.graph, measureGraph(f.graph), rules);
  geo = headingSlot(geo);
  const s = score(f.graph, geo, { viewports: [v] });
  const name = `${fx}-${variant}-elk-stack${extra.stack}${extra.direction ? "-" + extra.direction : ""}-${v}`;
  const svg = toSvg(f.graph, geo, s, `elk stack=${extra.stack}${extra.direction ? " " + extra.direction : ""} · ${fx}/${variant} · column ${v}`);
  writeFileSync(new URL(`../../../evidence/001/img/${name}.svg`, import.meta.url), svg);
  writeFileSync(new URL(`../../../evidence/001/img/${name}.png`, import.meta.url), toPng(svg));
  const x = s.summary;
  rows.push(`| ${fx}/${variant} | ${v} | ${JSON.stringify(extra)} | ${geo.invisibleEdges} | ${x.width} | ${x.height} | ${x.fit[v].minTextPx} | ${x.fit[v].pass ? "yes" : "no"} | ${x.crossings} | ${x.overlaps} | ${x.routeThroughNode} | ${x.routeThroughHeading} | ${x.ridesGroupBorder} | ${x.defects} | ${x.meanSingleWriterDist ?? ""} |`);
}
const md = "| fixture | column | rule | invisible edges | width | height | min text px | fits | crossings | overlaps | through node | through heading | rides border | defects | store-writer dist |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n" + rows.join("\n") + "\n";
writeFileSync(new URL("../../../evidence/001/data/scorecard-stack.md", import.meta.url), md);
console.log(md);
