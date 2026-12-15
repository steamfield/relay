// Follow-up to the original offset spike. Only exact, single-line token edits.
import assert from "node:assert/strict";
import { fences, position } from "./adapter.mjs";
import { readFileSync } from "node:fs";

function tokenMap(source, block) {
  if (!block.closed) return null;
  const lines = [...source.matchAll(/^([^\r\n]*)(?:\r?\n|$)/gm)];
  const body = block.body.replaceAll("\r\n", "\n");
  const parts = body.split("\n");
  if (block.end - block.start - 2 !== parts.length) return null;
  const units = Array(body.length).fill(null);
  let start = 0;
  for (const [n, part] of parts.entries()) {
    const line = lines[block.start + 1 + n];
    if (!line) return null;
    // Host already stripped containers and may have expanded a partial tab.
    // Anchor to the line end, keeping embedded spaces, tabs and trailing spaces.
    const content = part.replace(/^[ \t]*/, "");
    const prefix = line[1].length - content.length;
    if (
      !line[1].endsWith(content) ||
      !/^[ \t>]*$/.test(line[1].slice(0, prefix))
    )
      return null;
    for (let j = 0; j < content.length; j++) {
      units[start + part.length - content.length + j] =
        line.index + prefix + j + (process.env.BAD_MAP ? 1 : 0);
    }
    start += part.length + 1;
  }
  return { body, units };
}

function range(source, map, begin, end) {
  if (
    !map ||
    !Number.isInteger(begin) ||
    !Number.isInteger(end) ||
    begin < 0 ||
    end <= begin ||
    end > map.units.length
  )
    return null;
  const { body, units } = map;
  const from = units[begin];
  if (from === null || !body.slice(begin, end).isWellFormed()) return null;
  for (let i = begin; i < end; i++)
    if (units[i] !== from + i - begin) return null;
  const to = from + end - begin;
  return source.slice(from, to) === body.slice(begin, end) ? [from, to] : null;
}

const nested =
  "> - ~~~mermaid\r\n>   flowchart LR\r\n>   A[😀] --> B\r\n>   %%@relay 1\r\n>   ~~~\r\n";
const tab =
  "- \`\`\`mermaid\n\tflowchart LR\n\tA[😀] --> B\n\t%%@relay 1\n  \`\`\`\n";
const repeat =
  "> > ~~~mermaid\n> > flowchart LR\n> >\n> > B[😀] --> B  \n> > %%@relay 1\n> > ~~~";
const cases = { nested, tab, duplicate: nested + "\r\n" + nested, repeat };
const reports = [];
for (const host of ["remark", "markdown-it"]) {
  for (const [name, s] of Object.entries(cases)) {
    const blocks = fences(s, host);
    const b = blocks.at(-1);
    assert.equal(
      b.map === null,
      name === "tab" || (host === "remark" && name !== "repeat"),
    );
    const map = tokenMap(s, b);
    const start = map.body.lastIndexOf("B");
    const expected = s.lastIndexOf("B");
    const mapped = range(s, map, start, start + 1);
    assert.deepEqual(mapped, [expected, expected + 1], name + " " + host);
    assert.equal(range(s, map, 0, map.body.length), null);
    if (name === "tab") assert.equal(range(s, map, 0, 1), null);
    const emoji = map.body.indexOf("😀");
    assert.equal(range(s, map, emoji, emoji + 1), null);
    assert.deepEqual(range(s, map, emoji, emoji + 2), [
      s.lastIndexOf("😀"),
      s.lastIndexOf("😀") + 2,
    ]);
    const changed = s.slice(0, mapped[0]) + "Z" + s.slice(mapped[1]);
    assert.deepEqual(
      Buffer.from(changed),
      Buffer.from(s.slice(0, expected) + "Z" + s.slice(expected + 1)),
    );
    const again = fences(changed, host);
    assert.deepEqual(
      again.map((x) => x.body),
      blocks.map((x, i) =>
        i === blocks.length - 1
          ? x.body.replace(/B(?=\s*\r?\n%%@|\s*\r?\n  %%@)/, "Z")
          : x.body,
      ),
    );
    assert.equal(tokenMap(s, { ...b, body: b.body + "x" }), null);
    reports.push({ host, name, mapped, ...position(s, expected) });
  }
  for (const file of ["platform", "shop", "relay-walkthrough"]) {
    const source = readFileSync("../../Examples/" + file + ".md", "utf8");
    for (const block of fences(source, host)) {
      const map = tokenMap(source, block);
      assert.ok(map);
      for (const token of map.body.matchAll(/\S+/gu)) {
        const r = range(
          source,
          map,
          token.index,
          token.index + token[0].length,
        );
        assert.ok(r);
        assert.equal(source.slice(...r), token[0]);
      }
    }
  }
  const open = "~~~mermaid\nflowchart LR\n";
  assert.equal(tokenMap(open, fences(open, host)[0]), null);
}
console.log(JSON.stringify(reports, null, 2));
