import fs from 'node:fs';
import path from 'node:path';
import { buildTable } from './metrics.mjs';
import { FONTS } from './fonts.mjs';

fs.mkdirSync('out/tables', { recursive: true });
for (const f of FONTS) {
  const t = buildTable(f.files);
  fs.writeFileSync(`out/tables/${f.id}.json`, JSON.stringify(t));
  console.log(f.id, t.meta.family, t.meta.version, 'chars', t.meta.chars, 'pairs', Object.keys(t.pairs).length);
}
