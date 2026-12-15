// Full reproducible matrix for RFC 001. Writes evidence/001/data and evidence/001/img.
// Usage: npm run run   (or: node src/run.mjs --no-images)
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { sources, load } from "./fixtures.mjs";
import { measureGraph } from "./measure.mjs";
import { layoutElk } from "./engines/elk.mjs";
import { layoutDagre } from "./engines/dagre.mjs";
import { headingSlot } from "./relay-rules.mjs";
import { score } from "./score.mjs";
import { toSvg, toPng } from "./render.mjs";
import { sha256 } from "./parse.mjs";

const OUT = new URL("../../../evidence/001/", import.meta.url);
const IMG = new URL("img/", OUT), DATA = new URL("data/", OUT);
mkdirSync(IMG, { recursive: true }); mkdirSync(DATA, { recursive: true });
const images = !process.argv.includes("--no-images");
const VIEWPORTS = [1120, 720, 360, 320];

export const LADDER = {
  elk: [
    ["E0-raw", {}],
    ["E1-crossings", { crossings: true }],
    ["E2-split-ranks", { crossings: true, layerBound: 4 }],
    ["E3-placement", { crossings: true, layerBound: 4, placement: true }],
    ["E4-reserve-space", { crossings: true, layerBound: 4, placement: true, spacing: true }],
    ["E5-ports-trunks", { crossings: true, layerBound: 4, placement: true, spacing: true, ports: true }],
    ["E6-heading-slot", { crossings: true, layerBound: 4, placement: true, spacing: true, ports: true, headingSlot: true }],
  ],
  dagre: [
    ["D0-raw", {}],
    ["D1-reserve-space", { spacing: true }],
    ["D2-heading-spacer", { spacing: true, headingSpacer: true }],
    ["D3-orthogonal", { spacing: true, headingSpacer: true, orthogonal: true }],
    ["D4-heading-slot", { spacing: true, orthogonal: true, headingSlot: true }],
    ["D5-split-ranks", { spacing: true, orthogonal: true, headingSlot: true, splitRanks: 6 }],
  ],
};
// Single-rule alternatives tried and rejected (non-cumulative, compared against the step before).
const ALTERNATIVES = [
  ["elk", "A-mergeEdges", { crossings: true, spacing: true, mergeEdges: true }],
  ["elk", "A-minWidth", { crossings: true, minWidth: -1 }],
  ["elk", "A-modelOrder", { crossings: true, modelOrder: true }],
  ["elk", "A-no-split-with-ports", { crossings: true, placement: true, spacing: true, ports: true, headingSlot: true }],
  ["dagre", "A-longest-path", { ranker: "longest-path" }],
  ["dagre", "A-tight-tree", { ranker: "tight-tree" }],
];
import { LADDER_FINAL } from "./final.mjs";
const FINAL = { elk: LADDER.elk.at(-1)[1], dagre: LADDER.dagre.at(-1)[1] };
if (JSON.stringify(FINAL) !== JSON.stringify(LADDER_FINAL)) throw new Error("src/final.mjs is out of step with the ladder");

async function layout(engine, graph, rules) {
  const sizes = measureGraph(graph);
  let geo = engine === "elk" ? await layoutElk(graph, sizes, rules) : layoutDagre(graph, sizes, rules);
  if (rules.headingSlot) geo = headingSlot(geo);
  return { geo, sizes };
}
const geoHash = (geo) => sha256(JSON.stringify({ n: geo.nodes, e: geo.edges.map((e) => e.points), g: geo.groups }));
const traces = (s, ids) => Object.fromEntries(ids.map((id) => [id, s.issues.filter((i) => i.edge === id || i.edges?.includes(id)).map((i) => i.type)]));

async function timing(engine, graph, rules, n = 15) {
  const t = [];
  for (let i = 0; i < n; i++) t.push((await layout(engine, graph, rules)).geo.ms);
  t.sort((a, b) => a - b);
  return { medianMs: +t[Math.floor(n / 2)].toFixed(2), minMs: +t[0].toFixed(2), maxMs: +t.at(-1).toFixed(2), runs: n };
}

async function record(engine, step, rules, fixture = "platform", variant = "base", tag = "") {
  const f = load(fixture, variant);
  const { geo, sizes } = await layout(engine, f.graph, rules);
  const s = score(f.graph, geo, { viewports: VIEWPORTS });
  const name = `${fixture}-${variant}-${engine}-${step}${tag}`;
  if (images) {
    const svg = toSvg(f.graph, geo, s, `${engine} ${step} · ${fixture}/${variant}`);
    writeFileSync(new URL(name + ".svg", IMG), svg);
    writeFileSync(new URL(name + ".png", IMG), toPng(svg));
  }
  writeFileSync(new URL(name + ".json", DATA), JSON.stringify({ fixture, variant, digest: f.digest, engine, step, rules, sizes, geometry: geo, score: s }, null, 1));
  return { name, fixture, variant, engine, step, rules, geo, s, graph: f.graph };
}

const rows = [];
const PLATFORM_TRACES = ["e11", "e13", "e14", "e17", "e19", "e23"]; // payments, cache x2, events<->notify, replication
// 1. Ladders on the platform.
for (const engine of ["elk", "dagre"]) for (const [step, rules] of LADDER[engine]) {
  const r = await record(engine, step, rules);
  const dup = await layout(engine, r.graph, rules);
  rows.push({ ...r, deterministic: geoHash(dup.geo) === geoHash(r.geo), time: await timing(engine, r.graph, rules), traces: traces(r.s, PLATFORM_TRACES) });
}
for (const [engine, step, rules] of ALTERNATIVES) {
  const r = await record(engine, step, rules);
  rows.push({ ...r, alternative: true, time: await timing(engine, r.graph, rules), traces: traces(r.s, PLATFORM_TRACES) });
}
// 2. Variants and other fixtures with each engine's final rule set.
const variantRows = [];
for (const engine of ["elk", "dagre"]) {
  for (const variant of ["reversed", "addedWorker", "translated"]) variantRows.push(await record(engine, "final", FINAL[engine], "platform", variant));
  for (const fixture of ["orders", "payclient", "rr", "foreman", "billing"]) variantRows.push(await record(engine, "final", FINAL[engine], fixture, "base"));
}
// 3. Stability under reversed declaration order: pairwise left-right flips within base rows.
function flips(base, other, graph) {
  const c = (geo, id) => geo.nodes[id].x + geo.nodes[id].width / 2;
  const rowsOf = score(graph, base).rows;
  let pairs = 0, flipped = 0;
  for (const row of rowsOf) for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
    pairs++;
    if (Math.sign(c(base, row[i]) - c(base, row[j])) !== Math.sign(c(other, row[i]) - c(other, row[j]))) flipped++;
  }
  return { pairs, flipped };
}
const stability = {};
for (const engine of ["elk", "dagre"]) {
  const base = rows.find((r) => r.engine === engine && r.step === LADDER[engine].at(-1)[0]);
  const rev = variantRows.find((r) => r.engine === engine && r.variant === "reversed");
  stability[engine] = flips(base.geo, rev.geo, base.graph);
}
// 4. Width-budget selection (Relay-owned loop around the engine): for each fixture and
// column, try the authored direction then the flipped one, from the widest to the
// narrowest rank bound, and keep the first arrangement whose 13 px text stays >= 12 px.
const BUDGET_FIXTURES = [["platform", "base"], ["platform", "reversed"], ["platform", "addedWorker"], ["platform", "translated"],
  ["orders", "base"], ["payclient", "base"], ["rr", "base"], ["foreman", "base"], ["billing", "base"]];
const widthBudget = [];
for (const engine of ["elk", "dagre"]) for (const [fixture, variant] of BUDGET_FIXTURES) for (const v of VIEWPORTS) {
  const f = load(fixture, variant);
  const dirs = [f.graph.direction, f.graph.direction === "LR" ? "TB" : "LR"];
  const bounds = engine === "elk" ? [null, 6, 5, 4, 3, 2, 1] : [null, 6, 5, 4, 3, 2];
  let chosen = null, tries = 0;
  search: for (const direction of dirs) for (const bound of bounds) {
    tries++;
    const rules = { ...FINAL[engine], direction };
    delete rules.layerBound; delete rules.splitRanks;
    if (bound) rules[engine === "elk" ? "layerBound" : "splitRanks"] = bound;
    const { geo } = await layout(engine, f.graph, rules);
    const s = score(f.graph, geo, { viewports: [v] });
    const a = { engine, fixture, variant, viewport: v, direction, bound, width: Math.round(geo.width), height: Math.round(geo.height),
      minTextPx: s.summary.fit[v].minTextPx, pass: s.summary.fit[v].pass, defects: s.summary.defects, crossings: s.summary.crossings, overlaps: s.summary.overlaps, routeThroughNode: s.summary.routeThroughNode };
    if (a.pass) { chosen = a; break search; }
    if (!chosen || a.width < chosen.width) chosen = a;
  }
  chosen.tries = tries;
  widthBudget.push(chosen);
  if (images && chosen.pass && v <= 720 && fixture !== "platform") {
    const rules = { ...FINAL[engine], direction: chosen.direction }; delete rules.layerBound; delete rules.splitRanks;
    if (chosen.bound) rules[engine === "elk" ? "layerBound" : "splitRanks"] = chosen.bound;
    await record(engine, `fit${v}`, rules, fixture, variant);
  }
}
// 5. Dependency weight.
const sizeOf = (p) => { const b = readFileSync(new URL("../node_modules/" + p, import.meta.url)); return { bytes: b.length, gzip: gzipSync(b, { level: 9 }).length }; };
const deps = {
  elk: { file: "elkjs/lib/elk.bundled.js", ...sizeOf("elkjs/lib/elk.bundled.js"), version: JSON.parse(readFileSync(new URL("../node_modules/elkjs/package.json", import.meta.url))).version },
  dagre: { file: "@dagrejs/dagre/dist/dagre.esm.js", ...sizeOf("@dagrejs/dagre/dist/dagre.esm.js"), version: JSON.parse(readFileSync(new URL("../node_modules/@dagrejs/dagre/package.json", import.meta.url))).version },
};

const strip = ({ geo, graph, s, ...r }) => ({ ...r, summary: s.summary, issues: s.issues, rows: s.rows, singleWriter: s.singleWriter });
const result = {
  generated: "deterministic; timings vary by machine",
  node: process.version, platform: `${process.platform}-${process.arch}`,
  sources: sources().files,
  blocks: Object.fromEntries(Object.entries(sources().blocks).map(([k, b]) => [k, { file: b.file, fence: b.index, sha256: sha256(b.src) }])),
  deps, ladder: rows.map(strip), variants: variantRows.map(strip), stability, widthBudget,
};
writeFileSync(new URL("results.json", DATA), JSON.stringify(result, null, 1));

// Scorecard (markdown table) for the evidence README.
const cols = ["edgesLost", "crossings", "overlaps", "routeThroughNode", "routeThroughHeading", "ridesGroupBorder", "nodeOnHeading", "labelCollisions", "shortTerminals", "diagonalSegments", "bends", "pathLength", "width", "height", "maxRow", "meanSingleWriterDist", "reportsToReplica", "defects"];
const fitCell = (s) => VIEWPORTS.map((v) => `${s.summary.fit[v].pass ? "ok" : "no"} ${s.summary.fit[v].minTextPx}`).join(" / ");
let md = `| run | ${cols.join(" | ")} | fit 1120/720/360/320 (min text px) | median ms |\n|${"---|".repeat(cols.length + 3)}\n`;
for (const r of rows) md += `| ${r.engine} ${r.step} | ${cols.map((c) => r.s.summary[c]).join(" | ")} | ${fitCell(r.s)} | ${r.time.medianMs} |\n`;
writeFileSync(new URL("scorecard-ladder.md", DATA), md);
let md2 = `| run | ${cols.join(" | ")} | fit 1120/720/360/320 (min text px) |\n|${"---|".repeat(cols.length + 2)}\n`;
for (const r of variantRows) md2 += `| ${r.engine} ${r.fixture}/${r.variant} | ${cols.map((c) => r.s.summary[c]).join(" | ")} | ${fitCell(r.s)} |\n`;
writeFileSync(new URL("scorecard-variants.md", DATA), md2);
console.log(md); console.log(md2);
let md3 = "| engine | fixture | column | pass | direction | bound | width | min text px | defects | crossings | overlaps | through node |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n";
for (const a of widthBudget) md3 += `| ${a.engine} | ${a.fixture}/${a.variant} | ${a.viewport} | ${a.pass ? "yes" : "no"} | ${a.direction} | ${a.bound ?? "none"} | ${a.width} | ${a.minTextPx} | ${a.defects} | ${a.crossings} | ${a.overlaps} | ${a.routeThroughNode} |\n`;
writeFileSync(new URL("scorecard-width-budget.md", DATA), md3);
console.log(md3);
console.log("stability", JSON.stringify(stability)); console.log("deps", JSON.stringify(deps));
console.log("deterministic", rows.filter((r) => !r.alternative).map((r) => `${r.engine}:${r.step}=${r.deterministic}`).join(" "));
console.log("traces", rows.filter((r) => /E6|D5/.test(r.step)).map((r) => r.engine + " " + JSON.stringify(r.traces)).join("\n"));
