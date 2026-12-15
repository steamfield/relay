import path from 'node:path';
import { fileURLToPath } from 'node:url';
const NM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../node_modules/@fontsource');
const f = (pkg, sub, w) => path.join(NM, pkg, 'files', `${pkg}-${sub}-${w}-normal.woff2`);

// Candidate and its mono companion (latin + latin-ext subsets from fontsource).
export const CANDIDATE = { family: 'Atkinson Hyperlegible Next', pkg: 'atkinson-hyperlegible-next', weights: [400, 500, 600] };
export const MONO = { family: 'Atkinson Hyperlegible Mono', pkg: 'atkinson-hyperlegible-mono', weights: [400] };
// Stand-ins used to derive and test the conservative system-stack envelope.
export const STANDINS = [
  { family: 'Arimo', pkg: 'arimo', weights: [400, 500, 600] },             // Arial / Helvetica / Liberation Sans metrics
  { family: 'Roboto', pkg: 'roboto', weights: [400, 500, 600] },            // Android, ChromeOS
  { family: 'Noto Sans', pkg: 'noto-sans', weights: [400, 500, 600] },      // Linux, Android CJK-adjacent
  { family: 'DejaVu Sans', pkg: 'dejavu-sans', weights: [400, 700] },       // Linux default sans (wide)
];
export const SYSTEM_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
export const MONO_STACK = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export const files = (def, subsets = ['latin']) => def.weights.flatMap((w) => subsets.map((s) => ({ weight: w, subset: s, file: f(def.pkg, s, w) })));
import fs from 'node:fs';
const both = (pkg, w) => [f(pkg, 'latin', w), f(pkg, 'latin-ext', w)].filter((p) => fs.existsSync(p));
export const FONTS = [
  ...CANDIDATE.weights.map((w) => ({ id: `ui-${w}`, files: both(CANDIDATE.pkg, w) })),
  { id: 'mono-400', files: both(MONO.pkg, 400) },
  ...STANDINS.flatMap((s) => s.weights.map((w) => ({ id: `${s.pkg}-${w}`, files: both(s.pkg, w) }))),
];
