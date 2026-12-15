// Cross-check 002 text boxes against the unmodified 001 router. No renderer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../../001/src/fixtures.mjs';
import { LADDER_FINAL } from '../../001/src/final.mjs';
import { layoutElk } from '../../001/src/engines/elk.mjs';
import { headingSlot } from '../../001/src/relay-rules.mjs';
import { score } from '../../001/src/score.mjs';
import { parseBlocks, ROLES } from './corpus.mjs';
import { measure } from './metrics.mjs';
import { nodeSpec, minWidth, preferredWidth, portWidth, boxAt, degrees, wrap, ROW, PAD } from './box.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { envelope } = json('../../../evidence/002/data/summary.json');
const tables = Object.fromEntries(['ui-400','ui-500','ui-600','mono-400'].map(k => [k, json('../out/tables/' + k + '.json')]));
const mono = { ...tables['mono-400'], meta: { upem: 1000 }, adv: Object.fromEntries(Object.keys(tables['mono-400'].adv).map(k => [k,620])) };
const blocks = parseBlocks();
const stacks = { platform: { orders: '6 parts inside' }, orders: { payclient: '4 parts inside' } };
const results = [];
for (const face of ['system', 'bundled']) {
  const widthOf = (text, role) => {
    const { family, weight, size, tabular } = ROLES[role];
    const table = face === 'system' ? (family === 'mono' ? mono : envelope[weight]) : tables[family + '-' + weight];
    const result = measure(table, text, size, { kern: false, tabular: !!tabular });
    assert.equal(result.approx, 0, text);
    return result.advance + 1;
  };
  for (const [index, name] of ['platform','orders','payclient','rr','foreman','billing'].entries()) {
    const { graph } = load(name);
    const key = (index < 3 ? 'Examples/platform.md#' : 'Scenarios.md#') + (index % 3 + 1);
    const block = blocks.find(b => b.key === key);
    const rules = index === 0 ? LADDER_FINAL.elk : { crossings:true, placement:true, spacing:true, ports:true, stack:1, ...(['foreman','rr'].includes(name) ? {direction:'TB'} : {}) };
    for (const mode of ['preferred','minimum']) {
      const sizes = {};
      for (const [id, node] of graph.nodes) {
        const n = block.nodes[id];
        assert.equal(n.name, node.label);
        const spec = nodeSpec(n, { degree:degrees(block)[id], stack:stacks[name]?.[id] });
        const minimum = Math.max(Math.ceil(minWidth(spec, widthOf)), portWidth(spec));
        const width = mode === 'preferred' ? Math.max(minimum,preferredWidth(spec,widthOf),spec.stack ? Math.ceil(widthOf(spec.stack,'status')) + 2*PAD : 0) : minimum;
        const box = boxAt(spec,width,widthOf);
        assert.equal(box.broke,false, id);
        const lines = spec.stack ? wrap(spec.stack,'status',width - 2*PAD,widthOf).lines.length : 1;
        const height = Math.max(box.portAxis, box.contentH + (lines-1)*ROW.line);
        sizes[id] = { width, height };
      }
      if (process.env.DEFECT === 'missing-box') delete sizes[graph.nodes.keys().next().value];
      assert.deepEqual(Object.keys(sizes).sort(), [...graph.nodes.keys()].sort(), 'missing box');
      const raw = await layoutElk(graph, sizes, rules);
      for (const group of Object.values(raw.groups)) group.heading.width = Math.ceil(widthOf(group.label,'heading')) + 8;
      const geo = headingSlot(raw);
      const { summary, issues } = score(graph,geo);
      assert.equal(summary.hardFail,false, name);
      results.push({ face,name,mode, width:geo.width,height:geo.height,heading:geo.groups.background?.heading.width,defects:summary.defects,issues,sizes });
    }
  }
}
console.log(JSON.stringify(results,null,2));
