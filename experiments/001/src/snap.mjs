// node src/snap.mjs <engine> <rules-json> <fixture> <variant> <out-basename>
import { writeFileSync } from "node:fs";
import { load } from "./fixtures.mjs";
import { measureGraph } from "./measure.mjs";
import { layoutElk } from "./engines/elk.mjs";
import { layoutDagre } from "./engines/dagre.mjs";
import { score } from "./score.mjs";
import { toSvg, toPng } from "./render.mjs";
const [engine, rules, fx, variant, out] = process.argv.slice(2);
const f = load(fx, variant);
const geo = engine === "elk" ? await layoutElk(f.graph, measureGraph(f.graph), JSON.parse(rules)) : layoutDagre(f.graph, measureGraph(f.graph), JSON.parse(rules));
const s = score(f.graph, geo);
const svg = toSvg(f.graph, geo, s, `${engine} ${rules} ${fx}/${variant}`);
writeFileSync(out + ".svg", svg); writeFileSync(out + ".png", toPng(svg));
console.log(s.issues.map((i) => i.type + ":" + (i.edge ?? i.edges ?? i.node) + (i.group ? "@" + i.group : "")).join(" "));
