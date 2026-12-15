import assert from "node:assert/strict";
import { fences, select } from "./adapter.mjs";
for (const host of ["remark", "markdown-it"]) {
  for (const mode of ["marker", "plain"]) {
    for (const op of [
      "view",
      "step",
      "send",
      "then",
      "state",
      "kind",
      "poster",
      "owner",
      "summary",
      "rows",
      "subtitle",
    ]) {
      for (const [cmd, expected] of [
        [op, "failure:missing-marker"],
        [op + "Extra", mode === "marker" ? "pass" : "claim"],
      ]) {
        const [block] = fences(
          "~~~mermaid\r\nflowchart LR\r\n  %%@" + cmd + "\r\n~~~",
          host,
        );
        assert.equal(
          select(block, mode),
          expected,
          [host, mode, cmd].join(" "),
        );
      }
    }
  }
  console.log(
    host,
    "checked 11 orphan commands and their near matches in both modes",
  );
}
