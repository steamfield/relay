const [candidate, withDom] = process.argv.slice(2);
const start = performance.now();
const {examples} = await import('./corpus.mjs');
const source = examples.find(item => item.name === 'Examples/platform.md#1').source;
let load;
let parse;
try {
  let graph;
  if (candidate === 'scanner') {
    const {scan} = await import('./scanner.mjs');
    load = performance.now();
    graph = scan(source);
  } else {
    const {loadMermaid, graphFromMermaid} = await import('./oracle.mjs');
    const mermaid = await loadMermaid(candidate, withDom === 'dom');
    load = performance.now();
    graph = await graphFromMermaid(mermaid, source);
  }
  parse = performance.now();
  console.log(JSON.stringify({loadMs: load - start, parseMs: parse - load, coldTotalMs: parse - start, direction: graph.direction}));
} catch (error) {
  console.log(JSON.stringify({error: error.diagnostic?.message ?? error.message}));
}
