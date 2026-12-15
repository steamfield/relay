// Extracts every label from the checked-in stories plus synthetic stress strings.
// Sources are read in place and never copied; digests are recorded in the results.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const SOURCES = ['Scenarios.md', 'Examples/platform.md', 'Examples/shop.md', 'Examples/relay-walkthrough.md'];

export const digest = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');

const NODE = /\b([A-Za-z]\w*)(\[\(|\(\[|\[|\(|\{)([^\]\)\}\n]+?)(\)\]|\]\)|\]|\)|\})/g;
const SUBGRAPH = /^\s*subgraph\s+(\w+)\[([^\]]+)\]/;
const STATUS_WORDS = { idle: 'Idle', running: 'Running', waiting: 'Waiting', done: 'Done', failed: 'Failed' };
const q = (s) => (s || '').replace(/^"|"$/g, '');

/** One record per diagram block: nodes with every state they can show. */
export function parseBlocks() {
  const blocks = [];
  for (const rel of SOURCES) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    let n = 0;
    for (const m of text.matchAll(/```mermaid\n([\s\S]*?)```/g)) {
      const b = { key: `${rel}#${++n}`, nodes: {}, groups: [], edges: [], links: [], steps: [], summary: null };
      const owners = [];
      for (const line of m[1].split('\n')) {
        const sg = line.match(SUBGRAPH);
        if (sg) { b.groups.push(sg[2]); continue; }
        if (!line.includes('%%@')) {
          for (const nm of line.matchAll(NODE)) {
            const [, id, , label] = nm;
            if (id === 'subgraph' || id === 'flowchart' || id === 'graph') continue;
            (b.nodes[id] ??= { id, states: [], owners: [], kind: null, subtitle: null }).name = label.replace(/^\(|\)$/g, '');
          }
          for (const em of line.matchAll(/\|([^|]+)\|/g)) b.edges.push(em[1]);
          if (/(-->|==>|-\.->|-\.-|---)/.test(line)) {
            const ids = line.split(/\s*(?:-->|==>|-\.->|-\.-|---)(?:\|[^|]*\|)?\s*/).map((seg) => seg.match(/^\s*([A-Za-z]\w*)/)?.[1]);
            for (let i = 0; i + 1 < ids.length; i++) if (ids[i] && ids[i + 1]) b.links.push([ids[i], ids[i + 1]]);
          }
          continue;
        }
        const d = line.trim().replace(/^%%@/, '');
        let r;
        if ((r = d.match(/^kind (\w+) (\w+)/))) (b.nodes[r[1]] ??= { id: r[1], states: [], owners: [] }).kind = r[2];
        else if ((r = d.match(/^subtitle (\w+) (".*")/))) (b.nodes[r[1]] ??= { id: r[1], states: [], owners: [] }).subtitle = q(r[2]);
        else if ((r = d.match(/^state (\w+) (\w+)(?: (".*"))?/))) (b.nodes[r[1]] ??= { id: r[1], states: [], owners: [] }).states.push({ word: STATUS_WORDS[r[2]] ?? r[2], detail: q(r[3]) || null });
        else if ((r = d.match(/^owner (\w+) (\S+)/))) owners.push([r[1], r[2]]);
        else if ((r = d.match(/^send .*? "([^"]+)"/))) b.edges.push(r[1]);
        else if ((r = d.match(/^step \w+ "([^"]+)"/))) b.steps.push(r[1]);
        else if ((r = d.match(/^summary (".*")/))) b.summary = q(r[1]);
      }
      for (const [id, owner] of owners) {
        const nd = b.nodes[id]; if (!nd) continue;
        if (owner !== '-') nd.owners.push(b.nodes[owner]?.name ?? owner);
      }
      blocks.push(b);
    }
  }
  return blocks;
}

// Role -> CSS spec from DESIGN.md "Type and spacing" (px). Subtitle uses the status tier.
export const ROLES = {
  caption: { size: 16, weight: 500, family: 'ui' },
  name: { size: 15, weight: 600, family: 'ui' },
  heading: { size: 14, weight: 500, family: 'ui' },
  status: { size: 13, weight: 500, family: 'ui' },
  detail: { size: 13, weight: 400, family: 'ui' },
  route: { size: 13, weight: 400, family: 'ui' },
  subtitle: { size: 13, weight: 400, family: 'ui' },
  id: { size: 13, weight: 400, family: 'mono' },
  num: { size: 13, weight: 400, family: 'ui', tabular: true },
};

const IDENT = /^[\w.\-]+$/;

/** Flat list of {id, role, text, src} for the reference stories. */
export function storyStrings(blocks) {
  const out = [];
  const add = (role, text, src) => text && out.push({ role, text, src });
  const statusWords = ['Idle', 'Running', 'Waiting', 'Done', 'Failed', 'Blocked', 'Free', 'Stored', 'Locked by Agent 1', 'Locked by Agent 3', 'Held by PDF worker'];
  for (const w of statusWords) add('status', w, 'DESIGN.md state grammar + stories');
  for (const b of blocks) {
    for (const nd of Object.values(b.nodes)) {
      if (!nd.name) continue;
      add(IDENT.test(nd.name) && /[.\-]/.test(nd.name) ? 'id' : 'name', nd.name, b.key);
      add('subtitle', nd.subtitle, b.key);
      for (const s of nd.states) { add('status', s.word, b.key); add('detail', s.detail, b.key); }
      for (const o of nd.owners) add('status', `Locked by ${o}`, b.key);
    }
    for (const g of b.groups) add('heading', g, b.key);
    for (const e of b.edges) add('route', e, b.key);
    for (const s of b.steps) add('caption', s, b.key);
    add('caption', b.summary, b.key);
  }
  // Platform interiors: stack counts shown on nested plates.
  for (const t of ['6 parts inside', '4 parts inside', '23 parts']) add('status', t, 'mocks/assets/comps.js LEVEL');
  const seen = new Set();
  return out.filter((s) => { const k = `${s.role}|${s.text}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

const nfd = (s) => s.normalize('NFD');
/** Synthetic stress strings required by the RFC. Each has a tag naming what it probes. */
export function stressStrings() {
  const L = (tag, role, text) => ({ role, text, src: `stress:${tag}`, stress: tag });
  return [
    L('long-ident', 'id', 'order.events.v2.dead-letter-queue'),
    L('long-ident', 'id', 'idempotency-key-reconciliation-worker-eu-west-1'),
    L('long-ident', 'name', 'Idempotency-Key-Reconciliation-Worker'),
    L('long-ident', 'name', 'Internationalization'),
    L('ident-glyphs', 'id', '0O0O1lI1lI|!i'),
    L('ident-glyphs', 'id', 'm1-linux m4-mini site-e2e'),
    L('narrow-wide', 'detail', 'iiiiiiiiiiiiiiiiiiii'),
    L('narrow-wide', 'detail', 'WWWWWWWWWWWWWWWWWWWW'),
    L('narrow-wide', 'detail', 'mmmmmmmmmmmmmmmmmmmm'),
    L('kerning', 'name', 'AVATAR Tov Wy To Ty'),
    L('kerning', 'caption', 'Agents 2 and 3 wait on the laptop while Agent 1 holds every lock'),
    L('overhang', 'name', 'fjord Typography jf'),
    L('overhang', 'detail', 'ffl fj fy j, f; Jj Qy'),
    L('accents-nfc', 'name', 'Crème brûlée à la façon'),
    L('accents-nfd', 'name', nfd('Crème brûlée à la façon')),
    L('accents-ext', 'name', 'Łódź Žilina Ðakovo Şişli Ångström'),
    L('combining-stack', 'name', 'ạ́̂ ë̄ ǫ́'),
    L('combining-strike', 'name', 'Z̷a̷l̷g̷o̷'),
    L('cjk', 'name', '注文サービス'),
    L('cjk', 'subtitle', '決済クライアント 3回まで再試行'),
    L('cjk-mixed', 'name', 'Orders 注文 API'),
    L('hangul', 'name', '주문 서비스'),
    L('missing-gothic', 'name', '\u{10330}\u{10331}\u{10332}'),
    L('missing-emoji', 'name', 'Build 🧩 done'),
    L('missing-pua', 'name', 'Box  icon'),
    L('rtl-probe', 'name', 'خدمة الطلبات'),
    L('numerals', 'num', '0123456789'),
    L('numerals', 'num', '1111111111'),
    L('numerals', 'num', 'Step 3 of 6'),
    L('numerals', 'num', '18000 ms'),
    L('numerals', 'num', '1,234.50'),
    L('numerals', 'detail', '1111111111'),
    L('numerals', 'detail', '0123456789'),
    L('punct', 'caption', 'Don’t “quote” – dash — ellipsis… ×3 ·'),
    L('repeated-row', 'status', 'Running'),
  ];
}

/** Six mirrored summary rows (RFC wording read as: board rows that repeat each worker's name and status). */
export function mirroredRows() {
  const names = ['site-console', 'site-commands', 'site-e2e', 'Agent 1', 'm4-mini', 'bun test lib'];
  return names.map((n, i) => ({ name: n, status: ['Running', 'Waiting', 'Running', 'Done', 'Failed', 'Idle'][i], detail: ['Build console', 'Needs an answer', 'Browser tests', '3 passed', 'Delivery refused', null][i] }));
}
