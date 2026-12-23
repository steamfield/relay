import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { relayColors } from "./relay-colors";

const src = fileURLToPath(new URL("..", import.meta.url));

it("takes each of Relay's colors from the library, and types none of them", () => {
  const relays = new Set([...relayColors.values()].flatMap(({ light, dark }) => [light, dark]));
  expect(relays).toContain("#8fdfe6");
  const files = globSync("**/*.{astro,css,ts}", { cwd: src }).filter(
    (file) => !file.endsWith(".test.ts"),
  );
  expect(files).toContain("styles/global.css");

  const typed = files.flatMap((file) =>
    (readFileSync(src + file, "utf8").match(/#[0-9a-f]{6}\b/gi) ?? [])
      .filter((color) => relays.has(color.toLowerCase()))
      .map((color) => `${file}: ${color}`),
  );
  expect(typed).toEqual([]);
});
