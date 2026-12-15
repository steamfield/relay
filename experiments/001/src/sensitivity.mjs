// Text-size sensitivity: rerun each engine's final rules with smaller advances or name
// wrapping and report width and 1120/720/360/320 fit. Usage: node src/sensitivity.mjs
import { writeFileSync } from "node:fs";
import { load } from "./fixtures.mjs";
import { OPTIONS, measureGraph } from "./measure.mjs";
import { layoutElk } from "./engines/elk.mjs";
import { layoutDagre } from "./engines/dagre.mjs";
import { headingSlot } from "./relay-rules.mjs";
import { score } from "./score.mjs";
import { LADDER_FINAL } from "./final.mjs";

const CASES = [["platform", "base"], ["platform", "translated"], ["orders", "base"], ["payclient", "base"], ["rr", "base"], ["foreman", "base"], ["billing", "base"]];
const SETTINGS = [
  { label: "provisional (0.62/0.56 em)", advanceScale: 1, wrapWidth: 0 },
  { label: "advance x0.85", advanceScale: 0.85, wrapWidth: 0 },
  { label: "advance x0.85 + wrap names at 184 px", advanceScale: 0.85, wrapWidth: 184 },
  { label: "provisional + wrap names at 184 px", advanceScale: 1, wrapWidth: 184 },
];
const out = [];
for (const st of SETTINGS) {
  Object.assign(OPTIONS, { advanceScale: st.advanceScale, wrapWidth: st.wrapWidth });
  for (const engine of ["elk", "dagre"]) for (const [fx, variant] of CASES) {
    const f = load(fx, variant);
    const rules = LADDER_FINAL[engine];
    let geo = engine === "elk" ? await layoutElk(f.graph, measureGraph(f.graph), rules) : layoutDagre(f.graph, measureGraph(f.graph), rules);
    if (rules.headingSlot) geo = headingSlot(geo);
    const s = score(f.graph, geo);
    out.push({ setting: st.label, engine, fixture: `${fx}/${variant}`, width: Math.round(geo.width), defects: s.summary.defects,
      fit: Object.fromEntries(Object.entries(s.summary.fit).map(([v, x]) => [v, x.pass ? "ok" : `no ${x.minTextPx}`])) });
  }
}
Object.assign(OPTIONS, { advanceScale: 1, wrapWidth: 0 });
let md = "| text setting | engine | fixture | width | defects | 1120 | 720 | 360 | 320 |\n|---|---|---|---|---|---|---|---|---|\n";
for (const r of out) md += `| ${r.setting} | ${r.engine} | ${r.fixture} | ${r.width} | ${r.defects} | ${r.fit[1120]} | ${r.fit[720]} | ${r.fit[360]} | ${r.fit[320]} |\n`;
writeFileSync(new URL("../../../evidence/001/data/scorecard-text-sensitivity.md", import.meta.url), md);
writeFileSync(new URL("../../../evidence/001/data/text-sensitivity.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(md);
