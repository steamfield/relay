// Negative control: introduce one precise defect at a time, show which checks catch it,
// restore the source, and verify the digest matches the original. Writes only the log.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha } from './src/fixtures.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.RELAY_OUT ?? path.resolve(here, '../../evidence/007/data');
fs.mkdirSync(OUT, { recursive: true });

const DEFECTS = [
  { id: 'D1-shared-clock', file: 'src/nav.mjs', find: "    const s = this.vs();\n    const story = this.view().story;\n    if (!story || s.mode !== 'playing') return 0;", replace: "    const s = this.vs(this.root);\n    const story = this.view().story;\n    if (!story || this.vs().mode !== 'playing') return 0;",
    why: 'The visible child advances the parent checkpoint (the clock is shared across levels).' },
  { id: 'D2-ancestor-keeps-entry', file: 'src/nav.mjs', find: 'this.stack = this.stack.slice(0, i); }', replace: 'this.stack = this.stack.slice(0, i + 1); }',
    why: 'Choosing an ancestor leaves its own entry on the stack, so Back after "Shop" goes somewhere the reader just left.' },
  { id: 'D3-focus-return-heading', file: 'src/nav.mjs', find: '    return via.control;\n  }', replace: "    return 'heading';\n  }",
    why: 'Back focuses the heading instead of the control that opened the child.' },
  { id: 'D4-interrupt-records-unseen-view', file: 'src/nav.mjs', find: "if (this.policy.interrupt === 'replace') {", replace: 'if (false) {',
    why: 'An entrance that never settled is recorded as a visit.' },
  { id: 'D5-hidden-tab-advances', file: 'src/nav.mjs', find: 'if (this.destroyed || this.hidden || this.entering || this.reducedMotion) return 0;', replace: 'if (this.destroyed || this.entering || this.reducedMotion) return 0;',
    why: 'A hidden tab keeps advancing the story.' },
  { id: 'D6-reduced-motion-keeps-playing', file: 'src/nav.mjs', find: "    if (on && story && (s.mode === 'playing' || s.mode === 'paused')) {", replace: '    if (false && on && story && (s.mode === \'playing\' || s.mode === \'paused\')) {',
    why: 'Turning on reduced motion does not settle the current step.' },
  { id: 'D7-boundary-ids-counted', file: 'src/model.mjs', find: 'parent && neighbors.has(nid) ? boundary.set', replace: 'parent && neighbors.has(nid) && false ? boundary.set',
    why: 'Direct-neighbor ids are treated as new local parts (count and cue inflate, dashed context disappears).' },
  { id: 'D8-focus-lost-on-relabel', file: 'web/app.mjs', find: "    if (keep) { const b = el.querySelector(`[data-control=\"${CSS.escape(keep)}\"]`); if (b) b.focus(); }", replace: '',
    why: 'The player is re-rendered without restoring focus (Play becomes Pause and focus drops to the page).' },
];

const run = () => {
  const n = spawnSync(process.execPath, ['--test', '--test-reporter=spec', 'test/model.test.mjs', 'test/nav.test.mjs'], { cwd: here, encoding: 'utf8' });
  const nodeFail = [...n.stdout.matchAll(/^\s*✖ (.+?) \(/gm)].map((m) => m[1]).filter((x, i, a) => a.indexOf(x) === i);
  const b = spawnSync(process.execPath, ['test/browser.mjs'], { cwd: here, encoding: 'utf8' });
  const text = b.stdout + b.stderr;
  const browserFail = [...text.matchAll(/^FAILED \[(.+?)\] (.+)$/gm)].map((m) => `[${m[1]}] ${m[2]}`);
  const crashed = /TimeoutError|TypeError|ReferenceError|Error:/.test(text) && !browserFail.length ? text.split('\n').find((l) => /Error/.test(l)) : null;
  return { nodeStatus: n.status, nodeFail, browserStatus: b.status, browserFail, crashed, browserSummary: (text.match(/browser checks: .+/) || [''])[0] };
};

const originals = Object.fromEntries([...new Set(DEFECTS.map((d) => d.file))].map((f) => [f, fs.readFileSync(path.join(here, f), 'utf8')]));
const originalDigests = Object.fromEntries(Object.entries(originals).map(([f, s]) => [f, sha(s)]));
const baseline = run();
const results = [];
try {
  for (const d of DEFECTS) {
    const p = path.join(here, d.file);
    const src = originals[d.file];
    if (src.split(d.find).length !== 2) throw new Error(`${d.id}: anchor must occur exactly once`);
    fs.writeFileSync(p, src.replace(d.find, d.replace));
    let r;
    try { r = run(); } finally { fs.writeFileSync(p, src); }
    const detected = r.nodeStatus !== 0 || r.browserStatus !== 0;
    results.push({ id: d.id, why: d.why, detected, ...r });
    console.log(`${d.id}: ${detected ? 'caught' : 'NOT CAUGHT'} (node ${r.nodeFail.length}, browser ${r.browserFail.length}${r.crashed ? ', crashed' : ''})`);
  }
} finally {
  for (const [f, s] of Object.entries(originals)) fs.writeFileSync(path.join(here, f), s);
}
const restored = Object.fromEntries(Object.keys(originals).map((f) => [f, sha(fs.readFileSync(path.join(here, f), 'utf8')) === originalDigests[f]]));
fs.writeFileSync(path.join(OUT, 'negative-control.json'), JSON.stringify({ baseline, originalDigests, restoredIdentical: restored, results }, null, 1) + '\n');
const missed = results.filter((r) => !r.detected);
console.log(`baseline: node ${baseline.nodeStatus}, browser ${baseline.browserStatus}; restored identical: ${JSON.stringify(restored)}; missed: ${missed.length}`);
process.exit(missed.length || baseline.nodeStatus || baseline.browserStatus || Object.values(restored).includes(false) ? 1 : 0);
