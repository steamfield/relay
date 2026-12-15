// Vary one provisional heading box while keeping the recorded geometry fixed.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { load } from "./fixtures.mjs";
import { headingSlot } from "./relay-rules.mjs";
import { score } from "./score.mjs";

for (const [variant, step] of [["base", "E6-heading-slot"], ["reversed", "final"], ["addedWorker", "final"]]) {
  const file = new URL(`../../../evidence/001/data/platform-${variant}-elk-${step}.json`, import.meta.url);
  const { geometry } = JSON.parse(readFileSync(file, "utf8"));
  const { graph } = load("platform", variant);
  const widths = [130, 128, 126, 124];
  const observations = widths.map(width => {
    const input = structuredClone(geometry);
    input.groups.background.heading.width = width;
    const output = process.env.SKIP_SLOT ? input : headingSlot(input);
    const issues = score(graph, output).issues;
    assert.deepEqual(output.edges, geometry.edges);
    assert.deepEqual(output.nodes, geometry.nodes);
    return { width, x: output.groups.background.heading.x, issues };
  });
  assert.deepEqual(observations.at(-1).issues, []);
  assert.ok(observations[0].issues.some(i => i.group === "background" && i.type === "route-through-heading"));
  console.log(JSON.stringify({ variant, observations }));
}
