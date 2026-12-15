// Quick one-off: print the scored summary for a rule set. Usage:
// node src/explore.mjs elk '{"crossings":true}' [fixture] [variant]
import { load } from "./fixtures.mjs";
import { measureGraph } from "./measure.mjs";
import { layoutElk } from "./engines/elk.mjs";
import { layoutDagre } from "./engines/dagre.mjs";
import { score } from "./score.mjs";
const [engine, rules = "{}", fx = "platform", variant = "base"] = process.argv.slice(2);
const f = load(fx, variant);
const sizes = measureGraph(f.graph);
const geo = engine === "elk" ? await layoutElk(f.graph, sizes, JSON.parse(rules)) : layoutDagre(f.graph, sizes, JSON.parse(rules));
const s = score(f.graph, geo);
const { fit, ...rest } = s.summary;
console.log(JSON.stringify(rest), Object.entries(fit).map(([v, x]) => `${v}:${x.minTextPx}`).join(" "));
console.log("rows>1:", s.rows.map((r) => r.length + "[" + r.join(",") + "]").join(" "));
