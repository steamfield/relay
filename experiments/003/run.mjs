import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {comparison, digests, positioned, routes} from './corpus.mjs';
import {emphasis, scan, stripCommands} from './scanner.mjs';
import {graphFromMermaid, loadMermaid, scannerGraph} from './oracle.mjs';

const pins = {mermaid11: '11.16.1', mermaid12: '12.4.1', jsdom: '26.1.0'};
for (const [name, version] of Object.entries(pins)) {
  const {version: installed} = JSON.parse(readFileSync(new URL('node_modules/' + name + '/package.json', import.meta.url)));
  assert.equal(installed, version);
}

const reservedNodes = new Set(["style", "linkStyle", "class", "classDef", "click", "call"]);
const observedDifferences = [];
const compared = [];
const diagnostics = [];
const failures = [];
const apiEvidence = {};
const test = (name, operation) => {
  try {
    operation();
  } catch (error) {
    failures.push(name + '\n' + (error.stack ?? error.message));
  }
};
function checkSpan(source, range, expected) {
  const prefix = source.slice(0, range.start).split('\n');
  assert.equal(range.line, prefix.length);
  assert.equal(range.column, prefix.at(-1).length + 1);
  assert.equal(range.endColumn, range.column + range.end - range.start);
  assert.equal(source.slice(range.start, range.end), expected);
}

for (const fixture of positioned) {
  test(fixture.name, () => {
    assert.throws(() => scan(fixture.source), error => {
      const diagnostic = error.diagnostic;
      assert.equal(diagnostic.code, fixture.code);
      assert.equal(diagnostic.range.line, fixture.line);
      assert.equal(diagnostic.range.column, fixture.column);
      checkSpan(fixture.source, diagnostic.range, fixture.token);
      assert.ok(diagnostic.message && diagnostic.repair);
      if (fixture.related) {
        assert.equal(diagnostic.related.line, fixture.related.line);
        assert.equal(diagnostic.related.column, fixture.related.column);
      }
      diagnostics.push({name: fixture.name, ...diagnostic});
      return true;
    });
  });
}

for (const [name, source, expected] of routes) {
  test(name, () => assert.deepEqual(emphasis(scan('flowchart LR\n' + source)), expected));
}
test('non-string and blank input', () => {
  for (const input of [null, undefined, {}, 7, '', ' \r\n']) {
    assert.throws(() => scan(input), {diagnostic: {code: 'E_INPUT', range: {start: 0, end: 0, line: 1, column: 1, endColumn: 1},
      message: 'Expected a graph string.', repair: 'Provide a nonblank flowchart.'}});
  }
});
test('original valid ranges', () => {
  const {source} = comparison.find(item => item.name === 'quoted unicode tabs CRLF');
  const parsed = scan(source);
  assert.deepEqual(parsed.nodes[0].idRange, {start: 11, end: 12, line: 2, column: 2, endColumn: 3});
  checkSpan(source, parsed.nodes[0].labelRange, 'Élan 🚀 [UI]');
  checkSpan(source, parsed.edges[0].range, '==>|réponse|');
  checkSpan(source, parsed.edges[0].labelRange, 'réponse');
  checkSpan(source, parsed.metadata[0].argumentRanges[0], '"Quote: \\"yes\\" and slash \\\\"');
  const stripped = stripCommands(source);
  assert.equal(stripped.length, source.length);
  assert.deepEqual(stripped.match(/\r\n/g), source.match(/\r\n/g));
  assert.ok(stripped.includes('%% ordinary comment'));
  const ordinary = '%% Draft mentions %%@send a -> b\n%%@unknown still ordinary to Mermaid\n';
  assert.equal(stripCommands(ordinary), ordinary);
});
test('later graph can be parsed after selected error', () => {
  const broken = positioned.find(item => item.name === 'broken label');
  assert.throws(() => scan(broken.source), error => error.diagnostic?.code === broken.code);
  assert.deepEqual(scannerGraph(scan('flowchart LR\nx --> y\n')), {
    direction: 'LR', groups: [],
    nodes: [{id:'x', label:'x', shape:'square'}, {id:'y', label:'y', shape:'square'}],
    edges: [{from:'x', to:'y', label:'', style:'solid', weight:'normal', arrow:'arrow_point', length:1}],
  });
});

function message(error) {
  return (error.diagnostic?.message ?? error.message).split('\n').slice(0, 6).join('\n');
}

for (const name of ['mermaid11', 'mermaid12']) {
  const mermaid = await loadMermaid(name, true);
  const apiSource = comparison.find(item => item.name === 'Scenarios.md#1').source;
  const publicKeys = Object.keys(await mermaid.parse(apiSource));
  const {db} = await mermaid.mermaidAPI.getDiagramFromText(apiSource);
  const graphKeys = {
    node: Object.keys(db.getVertices().values().next().value),
    edge: Object.keys(db.getEdges()[0]),
    group: Object.keys(db.getSubGraphs()[0]),
  };
  const lockPath = name === 'mermaid11' ? 'node_modules/@mermaid-js/parser/' : 'node_modules/mermaid12/node_modules/@mermaid-js/parser/';
  const slimRoot = new URL(lockPath, import.meta.url);
  const slimPackage = JSON.parse(readFileSync(new URL('package.json', slimRoot)));
  const slimVersion = slimPackage.version;
  const slim = await import(new URL(slimPackage.exports['.'].import, slimRoot).href);
  let slimError;
  try {
    await slim.parse('flowchart', apiSource);
  } catch (error) {
    slimError = error.message;
  }
  test(name + ' API shape', () => {
    assert.deepEqual(publicKeys.sort(), ['config', 'diagramType']);
    assert.ok(Object.values(graphKeys).flat().every(key => !/range|span|location|offset/i.test(key)));
    assert.match(slimError, /unknown.*flowchart|flowchart.*not supported/i);
  });
  apiEvidence[name] = {publicKeys, graphKeys, slimVersion, slimError};
  for (const {source, name: fixture, ...provenance} of comparison) {
    if (/^sequenceDiagram\b/.test(source)) {
      const recognized = await mermaid.parse(source);
      test(name + ' unrelated sequence', () => assert.equal(recognized.diagramType, 'sequence'));
      compared.push({oracle: name, fixture, ...provenance, status: 'sequence unchanged'});
      continue;
    }
    let upstream;
    let upstreamError;
    try {
      upstream = await graphFromMermaid(mermaid, source);
      const stripped = await graphFromMermaid(mermaid, stripCommands(source));
      test(name + ' original vs stripped ' + fixture, () => assert.deepEqual(upstream, stripped));
    } catch (error) {
      upstreamError = message(error);
      // Verify a fixture rejected by the original is also rejected after stripping.
      try {
        await graphFromMermaid(mermaid, stripCommands(source));
        failures.push(name + ' stripping changed rejection for ' + fixture);
      } catch (strippedError) {
        test(name + ' rejection original vs stripped ' + fixture, () => assert.equal(message(strippedError), upstreamError));
      }
    }
    let actual;
    let scannerError;
    try {
      actual = scannerGraph(scan(source));
    } catch (error) {
      scannerError = error.diagnostic ?? message(error);
    }
    const keyword = fixture.startsWith('keyword ID ') && fixture.slice('keyword ID '.length);
    const isRestricted = reservedNodes.has(keyword);
    if (isRestricted) {
      test(name + ' reserved node ' + fixture, () => {
        if (['click', 'call'].includes(keyword)) {
          assert.equal(upstreamError, undefined);
          assert.equal(upstream.edges[0].from, keyword);
        } else {
          assert.match(upstreamError, /Expecting 'SPACE', got 'SQS'/);
        }
        assert.equal(scannerError.code, 'E_UNSUPPORTED');
        checkSpan(source, scannerError.range, keyword);
      });
      if (upstream) observedDifferences.push({oracle:name, fixture, scannerError, upstream});
    } else {
      test(name + ' graph ' + fixture, () => {
        assert.equal(upstreamError, undefined, JSON.stringify({upstreamError, actual, scannerError}));
        assert.equal(scannerError, undefined, JSON.stringify({scannerError, upstream}));
        assert.deepEqual(actual, upstream);
      });
    }
    compared.push({oracle: name, fixture, ...provenance, status: isRestricted ? 'reserved node' : 'comparison', graph: upstream});
  }
  for (const fixture of positioned) {
    let mermaidAccepts = false;
    let firstError;
    let mermaidLocation;
    try {
      await graphFromMermaid(mermaid, stripCommands(fixture.source));
      mermaidAccepts = true;
    } catch (error) {
      firstError = message(error);
      mermaidLocation = error.hash?.loc;
    }
    test(name + ' invalid corpus ' + fixture.name, () => assert.equal(mermaidAccepts, fixture.oracle, firstError));
    compared.push({oracle: name, fixture: fixture.name, mermaidAccepts, firstError, mermaidLocation});
  }
}

if (failures.length) {
  console.error(failures.join('\n\n'));
  process.exitCode = 1;
} else {
  const probeFile = fileURLToPath(new URL('probe.mjs', import.meta.url));
  const probe = (candidate, dom) => JSON.parse(execFileSync(process.execPath, [probeFile, candidate, dom], {encoding: 'utf8'}));
  const size = path => Number(execFileSync('du', ['-sk', path], {encoding: 'utf8'}).split(/\s+/)[0]) * 1024;
  const localPath = path => fileURLToPath(new URL(path, import.meta.url));
  const lock = JSON.parse(readFileSync(new URL('package-lock.json', import.meta.url)));
  const metrics = Object.fromEntries(['scanner', 'mermaid11', 'mermaid12'].map(name => [
    name,
    name === 'scanner'
      ? {sourceBytes: statSync(localPath('scanner.mjs')).size, cold: Array.from({length: 5}, () => probe(name, 'node'))}
      : {packageDiskBytes: size(localPath('node_modules/' + name)), withoutDom: probe(name, 'node'), cold: Array.from({length: 5}, () => probe(name, 'dom'))},
  ]));
  assert.ok(metrics.scanner.cold.every(sample => sample.direction === 'TB'));
  for (const name of ['mermaid11', 'mermaid12']) {
    assert.ok(metrics[name].cold.every(sample => sample.direction === 'TB'));
    assert.match(metrics[name].withoutDom.error, /DOMPurify/);
  }
  console.log(JSON.stringify({
    environment: {node: process.version, platform: process.platform, arch: process.arch},
    pins, digests, metrics, apiEvidence,
    scannerSha256: createHash('sha256').update(readFileSync(new URL('scanner.mjs', import.meta.url))).digest('hex'),
    sharedInstall: {diskBytes: size(localPath('node_modules')), jsdomDiskBytes: size(localPath('node_modules/jsdom')), packageEntries: Object.keys(lock.packages).length - 1},
    compared, observedDifferences, diagnostics, routes: routes.map(([name, , expected]) => ({name, result: expected})),
  }, null, 2));
}
