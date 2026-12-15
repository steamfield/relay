// Payload and fingerprint data. Writes evidence/002/data/payload.json and fingerprints.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import * as fontkit from 'fontkit';
import { analyze } from './analyze.mjs';
import { CANDIDATE, MONO, STANDINS, files } from './fonts.mjs';
import { parseBlocks, storyStrings, stressStrings, SOURCES, digest } from './corpus.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVID = path.resolve(HERE, '../../../evidence/002/data');
const NM = path.resolve(HERE, '../node_modules');
const r = analyze();
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const corpusChars = [...new Set([...storyStrings(parseBlocks()), ...stressStrings()].flatMap((s) => [...s.text.normalize('NFC')]))].filter((c) => c.codePointAt(0) < 0x2000 || /[–—‘’“”…×·]/.test(c)).join('');
let latin1 = ''; for (let c = 0x20; c < 0x7f; c++) latin1 += String.fromCharCode(c); for (let c = 0xa0; c < 0x100; c++) latin1 += String.fromCharCode(c);

const subset = {};
for (const def of [CANDIDATE, MONO]) for (const w of def.weights) {
  const fs_ = files(def).filter((f) => f.weight === w && f.subset === 'latin');
  const buf = fs.readFileSync(fs_[0].file);
  const ext = fs.readFileSync(files(def, ['latin-ext']).find((f) => f.weight === w && f.subset === 'latin-ext').file);
  const row = { fullLatin: buf.length, latinExt: ext.length };
  for (const [tag, text] of [['corpusChars', corpusChars], ['latin1', latin1]]) {
    const out = await subsetFont(buf, text, { targetFormat: 'woff2' });
    row[tag] = out.length; row[`${tag}Base64`] = Math.ceil(out.length / 3) * 4;
  }
  subset[`${def.pkg}-${w}`] = row;
}
const fingerprints = [];
for (const def of [CANDIDATE, MONO, ...STANDINS]) for (const f of files(def, ['latin', 'latin-ext'])) {
  if (!fs.existsSync(f.file)) continue;
  const buf = fs.readFileSync(f.file); const font = fontkit.openSync(f.file);
  fingerprints.push({ file: path.relative(NM, f.file), sha256: sha(buf), bytes: buf.length, family: font.familyName, fullName: font.fullName, postscript: font.postscriptName, version: String(font.version), upem: font.unitsPerEm, glyphs: font.numGlyphs, usWeightClass: font['OS/2']?.usWeightClass });
}
const pkgs = {};
for (const p of ['atkinson-hyperlegible-next', 'atkinson-hyperlegible-mono', 'arimo', 'roboto', 'noto-sans', 'dejavu-sans']) {
  const pj = JSON.parse(fs.readFileSync(path.join(NM, '@fontsource', p, 'package.json'), 'utf8'));
  const lic = fs.readFileSync(path.join(NM, '@fontsource', p, 'LICENSE'), 'utf8');
  pkgs[p] = { version: pj.version, license: pj.license, licenseFileSha256: sha(lic), reservedFontName: /Reserved Font Name/i.test(lic.split('PREAMBLE')[0]) ? 'declared in copyright header' : 'none declared in header', copyright: lic.split('\n')[0].slice(0, 160) };
}
fs.mkdirSync(EVID, { recursive: true });
fs.writeFileSync(path.join(EVID, 'payload.json'), JSON.stringify({ woff2: r.payload.sizes, tables: r.payload.tables, subset, corpusCharCount: [...corpusChars].length }, null, 1));
fs.writeFileSync(path.join(EVID, 'fingerprints.json'), JSON.stringify({ fonts: fingerprints, packages: pkgs, sources: Object.fromEntries(SOURCES.map((s) => [s, digest(s)])) }, null, 1));
console.log(JSON.stringify(subset, null, 1)); console.log(Object.entries(pkgs).map(([k, v]) => `${k} ${v.version} ${v.license} RFN:${v.reservedFontName}`).join('\n'));
