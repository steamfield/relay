/** What an author or a script gets when asking for a guide. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { loop } from "../src/guide/loop";
import { expectFailure, relay } from "./helpers/cli";

test.each([
  ["author", "author-guide.md", "systems to learn how to split up a large system."],
  ["systems", "large-systems.md", "author to learn how to write a diagram."],
])("guide prints the %s guide intact and points to the other topic", async (topic, file, next) => {
  const markdown = await readFile(resolve(import.meta.dirname, "../../../docs", file), "utf8");
  const intro = topic === "author" ? `${loop}\n\n` : "";
  const text = `${intro}${markdown}\nRun npx -y @steamfield/relay guide ${next}`;
  const args = topic === "author" ? ["guide"] : ["guide", topic];
  expect(await relay(args)).toEqual({ code: 0, stdout: `${text}\n`, stderr: "" });
  const { stdout, ...status } = await relay(["guide", topic, "--json"]);
  expect(status).toEqual({ code: 0, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({ ok: true, topic, text });
});

test("an unknown guide lists the available topics", async () => {
  await expectFailure(["guide", "design"], {
    code: "Usage",
    message: 'There is no guide called "design".',
    repair: "Use author or systems.",
  });
});

test("an extra argument gives the usage for guide", async () => {
  await expectFailure(["guide", "author", "systems"], {
    code: "Usage",
    message: 'Unexpected argument "systems".',
    repair: "Usage: relay guide [topic] [--json]",
  });
});
