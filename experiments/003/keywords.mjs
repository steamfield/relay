import assert from "node:assert/strict";
import { loadMermaid, graphFromMermaid, scannerGraph } from "./oracle.mjs";
import { scan } from "./scanner.mjs";
const outcomes = {
  style: "xxxxoo",
  linkStyle: "xxxxoo",
  class: "xxxxoo",
  classDef: "xxxxoo",
  interpolate: "xxxxxo",
  click: "oo-xoo",
  call: "ooxxoo",
  href: "ooxxoo",
  default: "ooooxo",
  Style: "oooooo",
  styleNode: "oooooo",
  Class: "oooooo",
  classdef: "oooooo",
  linkstyle: "oooooo",
};
const result = [];
for (const name of ["mermaid11", "mermaid12"]) {
  const mermaid = await loadMermaid(name, true);
  for (const [k, expected] of Object.entries(outcomes)) {
    const uses = [
      k + "[Name] --> n",
      "n --> " + k + "[Name]",
      k + " --> n",
      "n --> " + k,
      "subgraph " + k + "[Name]\n a[Item]\nend",
      'n["' + k + '"] --> a',
    ];
    const row = { oracle: name, id: k, upstream: "", relay: "" };
    for (const [i, use] of uses.entries()) {
      const source = "flowchart LR\n" + use + "\n";
      let graph;
      try {
        graph = await graphFromMermaid(mermaid, source);
      } catch (error) {
        assert.match(error.message, /Parse error|Lexical error/);
      }
      row.upstream += !graph ? "x" : graph.nodes.length === 0 ? "-" : "o";
      const restricted =
        i < 4
          ? [
              "style",
              "linkStyle",
              "class",
              "classDef",
              "interpolate",
              "click",
              "call",
              "href",
            ].includes(k)
          : i === 4 && ["default", "interpolate"].includes(k);
      if (restricted) {
        assert.throws(
          () => scan(source),
          (e) => {
            const { range, code, repair } = e.diagnostic;
            assert.equal(code, "E_UNSUPPORTED");
            assert.equal(source.slice(range.start, range.end), k);
            assert.ok(repair.includes(k));
            return true;
          },
          use,
        );
        row.relay += "x";
      } else {
        assert.deepEqual(scannerGraph(scan(source)), graph, use);
        row.relay += "o";
      }
    }
    assert.equal(row.upstream, expected, k);
    result.push(row);
  }
}
console.log(JSON.stringify(result, null, 2));
