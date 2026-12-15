import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const sha256 = content => createHash('sha256').update(content).digest('hex');
const files = ['Language.md', 'Scenarios.md', 'Examples/platform.md', 'Examples/shop.md', 'Examples/relay-walkthrough.md', 'RFCs/003-grammar.md', 'RFCs/README.md'];
const documents = Object.fromEntries(files.map(path => [path, readFileSync(new URL('../../' + path, import.meta.url), 'utf8')]));
export const digests = Object.fromEntries(files.map(path => [path, sha256(documents[path])]));

// The source pack uses top-level triple-backtick fences. This is a fixture extractor.
const fences = (path, info = 'mermaid') => [...documents[path].matchAll(
  new RegExp('^\x60{3}' + info + '\\n([\\s\\S]*?)^\x60{3}$', 'gm'),
)].map(match => ({
  source: match[1],
  path,
  line: documents[path].slice(0, match.index).split('\n').length + 1,
  digest: sha256(match[1]),
}));

const [checkout] = fences('Language.md');
const [retry] = fences('Language.md', 'text');
if (!checkout || !retry || !checkout.source.includes('  %%@step saved')) throw new Error('Checkout derivation no longer matches.');
const retrySource = checkout.source.replace('  %%@step saved', retry.source + '  %%@step saved');
export const examples = [
  ...['Scenarios.md', 'Examples/platform.md', 'Examples/shop.md', 'Examples/relay-walkthrough.md'].flatMap(path =>
    fences(path).map((fixture, index) => ({...fixture, name: path + '#' + (index + 1)}))),
  {...checkout, name: 'checkout'},
  {...checkout, source: retrySource, digest: sha256(retrySource), name: 'checkout-retry', insertFromLine: retry.line},
];

const graph = 'flowchart LR\na[Start] --> b[(Store)]\n';
const marker = graph + '%%@relay 1\n';
const step = marker + '%%@step go "Go"\n';
export const positioned = [
  {name: 'malformed escape CRLF', source: 'flowchart LR\r\n\ta["Élan 🚀 [UI]"] --> b\r\n\t%%@relay 1\r\n\t%%@step go "bad\\q"\r\n', code: 'E_SYNTAX', token: '"bad\\q"', line: 4, column: 13, oracle: true},
  {name: 'malformed init', source: 'flowchart LR\n%%{init: }%%\na --> b\n%%@relay 1\n', code: 'E_UNSUPPORTED', token: '%%{init: }%%', line: 2, column: 1, oracle: true},
  {name: 'broken label', source: 'flowchart LR\n  a[Open --> b\n%%@relay 1\n', code: 'E_SYNTAX', token: '[Open --> b', line: 2, column: 4, oracle: false},
  {name: 'unknown kind', source: marker + '%%@kind a vm\n', code: 'E_UNSUPPORTED', token: 'vm', line: 4, column: 11, oracle: true},
  {name: 'stale node CRLF', source: step.replace('Start', 'Élan 🚀').replaceAll('\n', '\r\n') + '\t%%@send stale -> b\r\n', code: 'E_REFERENCE', token: 'stale', line: 5, column: 10, oracle: true},
  {name: 'unknown version', source: graph + '\t%%@relay\t42\n', code: 'E_UNSUPPORTED', token: '42', line: 3, column: 11, oracle: true},
  {name: 'malformed version', source: graph + '%%@relay\n', code: 'E_SYNTAX', token: '%%@relay', line: 3, column: 1, oracle: true},
  {name: 'missing marker', source: graph + '%%@step go "Go"\n', code: 'E_SYNTAX', token: '%%@step go "Go"', line: 3, column: 1, oracle: true},
  {name: 'unknown poster', source: marker + '%%@poster gone\n%%@step go "Go"\n', code: 'E_REFERENCE', token: 'gone', line: 4, column: 11, oracle: true},
  {name: 'known unsupported style', source: graph + 'style a fill:beige\n', code: 'E_UNSUPPORTED', token: 'style a fill:beige', line: 3, column: 1, oracle: true},
  {name: 'selected unsupported multi-edge', source: 'flowchart LR\na & b --> c\n%%@relay 1\n', code: 'E_UNSUPPORTED', token: ' & b --> c', line: 2, column: 2, oracle: true},
  {name: 'valid Mermaid unspaced connector', source: 'flowchart LR\na-->b\n', code: 'E_SYNTAX', token: '-->b', line: 2, column: 2, oracle: true},
  {name: 'duplicate explicit node', source: graph + 'a[Again]\n', code: 'E_CONFLICT', token: 'a', line: 3, column: 1, related: {line: 2, column: 1}, oracle: true},
  {name: 'duplicate directed link', source: graph + 'a --> b\n', code: 'E_CONFLICT', token: '-->', line: 3, column: 3, related: {line: 2, column: 10}, oracle: true},
  {name: 'release while free', source: step + '%%@owner b -\n', code: 'E_CONFLICT', token: '-', line: 5, column: 12, oracle: true},
  {name: 'story graph resumes', source: marker + 'b --> c\n', code: 'E_SYNTAX', token: 'b --> c', line: 4, column: 1, oracle: true},
];

const variants = [
  {name: 'quoted unicode tabs CRLF', source: 'graph\tTD\r\n\ta["Élan 🚀 [UI]"]\t==>|réponse|\tb(Worker)\r\n\ta -.-> c{Ready?}\r\n\t%% ordinary comment\r\n\t%%@relay\t1\r\n\t%%@summary\t"Quote: \\"yes\\" and slash \\\\"\r\n'},
  {name: 'group with outside reference', source: 'flowchart BT\nsubgraph here[Local]\n  b[Worker]\nend\na --> b\nb --> a\n'},
  {name: 'label with intentional padding', source: 'flowchart LR\na[" A "] -->| jump | b[ B ]\n'},
  ...['call', 'default', 'style', 'linkStyle', 'click', 'class', 'classDef'].map(name => ({
    name: 'keyword ID ' + name, source: 'flowchart LR\n' + name + '[Keyword] --> node\n',
  })),
  {name: 'ordinary comment mentions Relay', source: 'flowchart LR\n%% Write %%@relay 1 later.\na --> b\n'},
];

export const comparison = [...examples, ...variants];
export const routes = [
  ['solid chain', 'a --> b --> c', {resting: ['a>b', 'b>c']}],
  ['reordered solid chain', 'b --> c\na --> b', {resting: ['b>c', 'a>b']}],
  ['plain fork', 'a --> good\na --> bad', {resting: []}],
  ['explicit fork', 'a ==> good\na --> bad', {resting: ['a>good']}],
  ['branch reorder', 'a --> bad\na ==> good', {resting: ['a>good']}],
  ['longer failure', 'a --> bad --> wait --> lost\na ==> good', {resting: ['a>good']}],
  ['longer failure unmarked', 'a --> bad --> wait --> lost\na --> good', {resting: []}],
  ['moved emphasis', 'a ==> bad --> wait --> lost\na --> good', {resting: ['a>bad']}],
  ['join', 'a --> c\nb --> c', {resting: []}],
  ['dotted chain', 'a --> b -.-> c', {resting: []}],
  ['cycle', 'a --> b --> c --> a', {resting: []}],
  ['disconnected', 'a --> b\nc', {resting: []}],
  ['disconnected cycle plus chain', 'a --> b\nc --> d\nd --> c', {resting: []}],
  ['marker only', 'a ==> b\n%%@relay 1', {resting: ['a>b']}],
  ['story without hold', 'a ==> b\n%%@relay 1\n%%@step work "Work"\n%%@send a -> b', {resting: [], alignment: ['a>b'], holds: [[{}]]}],
  ['story hold and release', 'a ==> b\n%%@relay 1\n%%@step work "Work"\n%%@send a -> b\n%%@owner b a\n%%@step endWork "Release"\n%%@owner b -', {resting: [], alignment: ['a>b'], holds: [[{b: 'a'}], [{}]]}],
];
