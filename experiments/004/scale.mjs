import assert from "node:assert/strict";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { encode } from "./fixtures.mjs";
import { sample } from "./sample.mjs";

// Generate source alongside the intermediate form so the byte ceiling can be checked.
export function makeCase(changes) {
  const nodes = Array.from({ length: 24 }, (_, i) => "n" + i);
  const routes = Object.fromEntries(
    nodes.slice(0, -1).map((id, i) => [id + ">" + nodes[i + 1], 100]),
  );
  const lines = [
    "flowchart LR",
    nodes.join(" --> "),
    "%%@relay 1",
    "%%@poster s0",
  ];
  const steps = Array.from({ length: 40 }, (_, s) => {
    const caption = "Round " + s;
    lines.push("%%@step s" + s + ' "' + caption + '"');
    const phases = Array.from({ length: 4 }, (_, p) => {
      const serial = s * 4 + p;
      const i = serial % 23;
      const from = nodes[i],
        to = nodes[i + 1];
      if (p) lines.push("%%@then");
      lines.push("%%@send " + from + " -> " + to);
      const writes = Array.from({ length: changes }, (_, j) => {
        const id = nodes[(i + 1 + j) % 24];
        const state = (serial + j) % 3 === 0 ? "waiting" : "running";
        const detail = "Phase " + serial + " part " + j;
        lines.push("%%@state " + id + " " + state + ' "' + detail + '"');
        return [id, "state", state, detail];
      });
      return { sends: [{ from, to, label: null, tone: null }], writes };
    });
    return { id: "s" + s, caption, duration: 4300, phases };
  });
  return {
    source: lines.join("\n") + "\n",
    story: { nodes, routes, steps, poster: "s0" },
  };
}

for (const changes of [1, 4]) {
  const { source, story } = makeCase(changes);
  const sourceBytes = Buffer.byteLength(source);
  assert.ok(sourceBytes <= 32768);
  const sizes = {},
    scenes = [];
  for (const format of ["snapshots", "writes"]) {
    const raw = JSON.stringify(encode(story, format));
    sizes[format] = {
      raw: Buffer.byteLength(raw),
      gzip: gzipSync(raw).length,
      brotli: brotliCompressSync(raw).length,
    };
    scenes.push(JSON.parse(raw));
  }
  if (process.env.DROP_WRITE) scenes[1].steps[0].timed[0].writes.pop();
  let probes = 0;
  for (const step of scenes[0].steps)
    for (const phase of step.timed)
      for (const offset of [-1, 0, 1]) {
        const time = phase.arrive + offset;
        assert.deepEqual(
          sample(scenes[0], time),
          sample(scenes[1], time),
          "mismatch at " + time + " ms",
        );
        probes++;
      }
  console.log(JSON.stringify({ changes, sourceBytes, probes, sizes }));
}
