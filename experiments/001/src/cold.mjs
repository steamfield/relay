// Cold start: import + first layout of the platform in a fresh process.
// Usage: node src/cold.mjs elk|dagre
const t0 = performance.now();
const engine = process.argv[2];
const { load } = await import("./fixtures.mjs");
const { measureGraph } = await import("./measure.mjs");
const { LADDER_FINAL } = await import("./final.mjs");
const f = load("platform");
const t1 = performance.now();
const mod = engine === "elk" ? await import("./engines/elk.mjs") : await import("./engines/dagre.mjs");
const t2 = performance.now();
await (engine === "elk" ? mod.layoutElk : mod.layoutDagre)(f.graph, measureGraph(f.graph), LADDER_FINAL[engine]);
const t3 = performance.now();
console.log(JSON.stringify({ engine, importMs: +(t2 - t1).toFixed(1), firstLayoutMs: +(t3 - t2).toFixed(1), totalMs: +(t3 - t0).toFixed(1) }));
