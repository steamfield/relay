// Acceptance checks for the RFC 001 harness, run through its public entry points.
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "../src/fixtures.mjs";
import { measureGraph } from "../src/measure.mjs";
import { layoutElk } from "../src/engines/elk.mjs";
import { layoutDagre } from "../src/engines/dagre.mjs";
import { headingSlot } from "../src/relay-rules.mjs";
import { score } from "../src/score.mjs";
import { LADDER_FINAL } from "../src/final.mjs";

test("platform fixture matches the RFC counts", () => {
  const { graph: g } = load("platform");
  assert.equal(g.nodes.size, 23);
  assert.equal(g.edges.length, 25);
  assert.equal(g.groups.length, 2);
  assert.equal(g.edges.filter((e) => e.style === "thick").length, 6);
  // Interiors: six and four internal parts plus their boundary neighbours.
  assert.equal(load("orders").graph.nodes.size, 10);
  assert.equal(load("payclient").graph.nodes.size, 6);
});

async function finalElk(fx = "platform", variant = "base") {
  const f = load(fx, variant);
  const geo = headingSlot(await layoutElk(f.graph, measureGraph(f.graph), LADDER_FINAL.elk));
  return { f, geo, s: score(f.graph, geo) };
}

test("final ELK rules keep every link and route cleanly at 1120", async () => {
  const { s } = await finalElk();
  assert.equal(s.summary.edgesLost, 0, "lost edges");
  assert.equal(s.summary.detachedTerminals, 0, "detached terminals");
  assert.equal(s.summary.crossings, 0, "crossings");
  assert.equal(s.summary.overlaps, 0, "overlapping unrelated routes");
  assert.equal(s.summary.routeThroughNode, 0, "routes through nodes");
  assert.equal(s.summary.fit[1120].pass, true, "fits 1120 at >= 12 px");
});

test("final ELK layout is deterministic", async () => {
  const a = await finalElk(), b = await finalElk();
  assert.deepEqual(a.geo.nodes, b.geo.nodes);
  assert.deepEqual(a.geo.edges.map((e) => e.points), b.geo.edges.map((e) => e.points));
});

test("Payments, replication and retry routes are traceable under ELK", async () => {
  const { s } = await finalElk();
  for (const id of ["e11", "e19", "e23"]) {
    assert.deepEqual(s.issues.filter((i) => i.edge === id || i.edges?.includes(id)), [], `issues on ${id}`);
  }
});

test("Dagre final rules keep every link", () => {
  const f = load("platform");
  const geo = layoutDagre(f.graph, measureGraph(f.graph), LADDER_FINAL.dagre);
  assert.equal(score(f.graph, geo).summary.edgesLost, 0);
});

test("scorer detects a crossing, a route through a node and a lost edge", () => {
  const g = {
    direction: "TB", groups: [],
    nodes: new Map(["a", "b", "c", "d", "x"].map((id) => [id, { id, label: id, shape: "rect" }])),
    edges: [{ id: "e0", from: "a", to: "b", style: "plain" }, { id: "e1", from: "c", to: "d", style: "plain" }, { id: "e2", from: "a", to: "d", style: "plain" }],
  };
  const box = (x, y) => ({ x, y, width: 40, height: 20 });
  const geo = {
    width: 400, height: 400, groups: {},
    nodes: { a: box(0, 0), b: box(200, 200), c: box(200, 0), d: box(0, 200), x: box(80, 90) },
    edges: [
      { id: "e0", from: "a", to: "b", style: "plain", points: [{ x: 40, y: 20 }, { x: 200, y: 200 }] },
      { id: "e1", from: "c", to: "d", style: "plain", points: [{ x: 200, y: 20 }, { x: 40, y: 200 }] },
    ],
  };
  const s = score(g, geo).summary;
  assert.equal(s.crossings, 1);
  assert.ok(s.routeThroughNode >= 1);
  assert.equal(s.edgesLost, 1);
});
