import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const scanner = new URL('./scanner.mjs', import.meta.url);
const runner = fileURLToPath(new URL('./run.mjs', import.meta.url));
const original = readFileSync(scanner, 'utf8');
const digest = source => createHash('sha256').update(source).digest('hex');
const defect = original.replace("'==>': ['solid', 'thick']", "'==>': ['solid', 'normal']");
assert.notEqual(defect, original);
let result;
try {
  writeFileSync(scanner, defect);
  result = spawnSync(process.execPath, [runner], {encoding: 'utf8'});
} finally {
  writeFileSync(scanner, original);
}
if (result.error) throw result.error;
assert.equal(result.status, 1, result.stderr);
const firstLines = result.stderr.split('\n');
assert.match(result.stderr, /explicit fork\nAssertionError/);
assert.match(result.stderr, /mermaid11 graph Examples\/platform\.md#1\nAssertionError/);
assert.match(result.stderr, /mermaid12 graph Examples\/platform\.md#1\nAssertionError/);
const graphFailure = name => firstLines.find(line => line === name + ' graph Examples/platform.md#1');
assert.equal(readFileSync(scanner, 'utf8'), original);
console.log(JSON.stringify({
  defect: 'Scanner records ==> as normal weight instead of thick.',
  exit: result.status,
  firstFailure: firstLines.slice(0, firstLines.findIndex(line => line.startsWith('    at '))).join('\n'),
  graphFailures: ['mermaid11', 'mermaid12'].map(graphFailure),
  restoredScannerSha256: digest(original),
}, null, 2));
