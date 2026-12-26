/** Playground addresses produced by relay link and handed to the browser by relay open. */
import { decodeLink } from "@steamfield/relay/link";
import { expect, test } from "vitest";
import { folder, relay } from "./helpers/cli";

const base = "https://example.test/relay/";
const env = { RELAY_PLAYGROUND_URL: `${base}?token=secret#read` };
const diagram = "```mermaid\nflowchart LR\nCart --> Pay\n%%@relay 1\n```\n";
const plain = "```mermaid\nflowchart LR\nPrivate --> Notes\n```\n";
const stdin = `Private introduction.\n\n${diagram}\nPrivate notes.\n\n${plain}`;

async function expectLink(url: string, address: string, markdown: string) {
  const { hash } = new URL(url);
  expect(hash).toMatch(/^#playground\/v1\/[\w-]+$/);
  expect(url).toBe(address + hash);
  const decoded = await decodeLink(hash);
  expect(decoded.ok && decoded.value).toBe(markdown);
}

test("link prints just the address, without its query or old hash and excluding prose but keeping ordinary diagrams", async () => {
  const cwd = await folder({ "shop.md": stdin });
  const printed = await relay(["link", "shop.md"], { cwd, env });
  const url = printed.stdout.trim();
  expect(printed).toEqual({ code: 0, stdout: `${url}\n`, stderr: "" });
  await expectLink(url, base, `${diagram}\n---\n\n${plain}`);
});

test("link refuses a file with errors even when another diagram works", async () => {
  const broken = diagram.replace("Cart --> Pay", "Cart -->");
  const cwd = await folder({ "broken.md": `${diagram}\nNext.\n\n${broken}` });
  const printed = await relay(["link", "broken.md"], { cwd, env });
  expect(printed).toEqual({
    code: 1,
    stdout: "",
    stderr: "relay: broken.md has 1 error. Run relay check broken.md.\n",
  });
});

test("open reports a missing Relay diagram as a JSON document error", async () => {
  const printed = await relay(["open", "-", "--json"], { env, stdin: "# Notes" });
  expect(printed.code).toBe(1);
  expect(printed.stderr).toBe("");
  expect(JSON.parse(printed.stdout)).toEqual({
    ok: false,
    error: {
      code: "NotLinkable",
      message: "stdin has no Relay diagram.",
      repair: "Add a mermaid fence with a diagram Relay draws.",
    },
  });
});

test("link goes to the public Playground unless the person set another", async () => {
  const result = await relay(["link", "-"], { stdin });
  expect(result.code).toBe(0);
  expect(result.stdout).toMatch(/^https:\/\/relay\.steamfield\.io\/playground\/#/);
});

test.each([
  "http://localhost.example.test/",
  "https://riley:hunter2@example.test/",
  "https://:hunter2@example.test/",
  "hunter2",
])("link rejects %s and doesn't repeat it", async (address) => {
  const printed = await relay(["link", "-", "--json"], {
    env: { RELAY_PLAYGROUND_URL: address },
    stdin,
  });
  expect(printed.code).toBe(2);
  expect(printed.stderr).toBe("");
  expect(JSON.parse(printed.stdout)).toEqual({
    ok: false,
    error: {
      code: "NoPlayground",
      message: "RELAY_PLAYGROUND_URL isn’t an address Relay can link to.",
      repair:
        "Use one that starts with https://, or http://localhost while testing, without a user name or password.",
    },
  });
});

test("a long address still prints, with a warning only in text mode", async () => {
  const comments = Array.from(
    { length: 1500 },
    (_, i) => `%% Order ${(i ** 3).toString(36)}\n`,
  ).join("");
  const source = diagram.replace("%%@relay", `${comments}%%@relay`);
  const options = { env, stdin: source };
  const printed = await relay(["link", "-"], options);
  const url = printed.stdout.trim();
  expect(url.length).toBeGreaterThan(8000);
  expect(printed).toEqual({
    code: 0,
    stdout: `${url}\n`,
    stderr: `The link has ${url.length} characters, and some chat apps cut long links.\n`,
  });
  await expectLink(url, base, source);
  const json = await relay(["link", "-", "--json"], options);
  expect(json.code).toBe(0);
  expect(json.stderr).toBe("");
  expect(JSON.parse(json.stdout)).toEqual({ ok: true, url, length: url.length, long: true });
});

test("open passes the reported address to the browser exactly once", async () => {
  const address = "http://127.0.0.1:4322/relay/";
  const opened: string[][] = [];
  const printed = await relay(["open", "-", "--json"], {
    env: { RELAY_PLAYGROUND_URL: address },
    stdin,
    openUrl: async (...args) => {
      opened.push(args);
    },
  });
  expect(printed.code).toBe(0);
  expect(printed.stderr).toBe("");
  const json = JSON.parse(printed.stdout);
  await expectLink(json.url, address, `${diagram}\n---\n\n${plain}`);
  expect(json).toEqual({ ok: true, url: json.url, length: json.url.length, long: false });
  expect(opened).toEqual([[json.url]]);
});

test("open exits 2 and gives the address to open manually when the browser fails", async () => {
  const printed = await relay(["open", "-"], {
    env,
    stdin,
    openUrl: async () => {
      throw new Error("Browser unavailable");
    },
  });
  const url = printed.stderr.trim().split(" ").at(-1) ?? "";
  expect(printed).toEqual({
    code: 2,
    stdout: "",
    stderr: `relay: Relay could not open your browser. Open this yourself: ${url}\n`,
  });
  await expectLink(url, base, `${diagram}\n---\n\n${plain}`);
});

const crowd = Array.from({ length: 14 }, (_, i) =>
  Array.from({ length: i }, (_, j) => `p${j} -->|${"W".repeat(80)}| p${i}`),
)
  .flat()
  .join("\n");

test.each([
  ["can't be read", "a[Shop --> b"],
  ["can't be laid out", crowd],
])("link notes an ordinary diagram that %s and omits it from the address", async (_, graph) => {
  const cwd = await folder({
    "shop.md": `${plain}\nText.\n\n~~~mermaid\nflowchart LR\n${graph}\n~~~\n`,
  });
  const printed = await relay(["link", "shop.md"], { cwd, env });
  const url = printed.stdout.trim();
  expect(printed).toEqual({
    code: 0,
    stdout: `${url}\n`,
    stderr: "Left out 1 diagram that Relay can’t draw.\n",
  });
  await expectLink(url, base, plain);
});

test("link says when Relay can't draw the only diagram", async () => {
  const cwd = await folder({ "bad.md": "~~~mermaid\nflowchart LR\na[Shop --> b\n~~~\n" });
  expect(await relay(["link", "bad.md"], { cwd, env })).toEqual({
    code: 1,
    stdout: "",
    stderr: "relay: Relay can’t draw the diagrams in bad.md. Run relay check bad.md.\n",
  });
});
