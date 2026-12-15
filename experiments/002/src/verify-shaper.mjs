// Cross-checks the pure table estimator against HarfBuzz (harfbuzzjs, the shaper browsers use), no browser involved.
import * as hb from 'harfbuzzjs';
import wawoff2 from 'wawoff2';
import * as fontkit from 'fontkit';
import fs from 'node:fs';
import { measure } from './metrics.mjs';
import { files, CANDIDATE } from './fonts.mjs';
import { parseBlocks, storyStrings, stressStrings, ROLES } from './corpus.mjs';

const items = [...storyStrings(parseBlocks()), ...stressStrings()].filter((s) => ROLES[s.role].family === 'ui');
const out = { checked: 0, maxKernDiff: 0, maxAdvDiff: 0, version: hb.version?.() ?? null };
for (const w of CANDIDATE.weights) {
  const latin = files(CANDIDATE).find((f) => f.weight === w && f.subset === 'latin').file;
  const ttf = await wawoff2.decompress(fs.readFileSync(latin));
  const font = new hb.Font(new hb.Face(new hb.Blob(ttf)));
  const cps = new Set(fontkit.openSync(latin).characterSet);
  const table = JSON.parse(fs.readFileSync(`out/tables/ui-${w}.json`));
  const shape = (txt, kern) => { const b = new hb.Buffer(); b.addText(txt); b.guessSegmentProperties(); hb.shape(font, b, kern ? undefined : [hb.Feature.fromString('-kern')]); return b.getGlyphPositions().reduce((a, p) => a + p.xAdvance, 0); };
  for (const it of items) {
    if (ROLES[it.role].weight !== w || ROLES[it.role].tabular) continue;
    const t = it.text.normalize('NFC');
    if (![...t].every((c) => cps.has(c.codePointAt(0)) && !/\p{M}/u.test(c))) continue;
    const size = ROLES[it.role].size;
    out.checked++;
    out.maxKernDiff = Math.max(out.maxKernDiff, Math.abs(shape(t, true) * size / 1000 - measure(table, t, size, { kern: true }).advance));
    out.maxAdvDiff = Math.max(out.maxAdvDiff, Math.abs(shape(t, false) * size / 1000 - measure(table, t, size, { kern: false }).advance));
  }
}
console.log(JSON.stringify(out));
