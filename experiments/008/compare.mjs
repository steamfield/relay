import { chromium } from "playwright";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const draft = process.env.DRAFT ? "corrected" : "matched";
const fixture = JSON.parse(readFileSync("foreman-" + draft + ".json")).views[0]
  .scenarios[0];
assert.deepEqual(
  fixture.steps.map((s) => [s.id, s.start, s.end]),
  [
    ["start", 0, 3200],
    ["assign", 3200, 6400],
    ["held", 6400, 10900],
    ["resume", 10900, 14900],
  ],
);
assert.deepEqual(
  fixture.steps.flatMap((s) =>
    s.tracks.map((t) => [t.from, t.to, t.start, t.end]),
  ),
  [
    ["lead", "board", 0, 700],
    ["board", "consoleJob", 3200, 3900],
    ["board", "commands", 3200, 3900],
    ["board", "checks", 3200, 3900],
    ["commands", "board", 6400, 7100],
    ["board", "lead", 7100, 7800],
    ["lead", "board", 10900, 11600],
    ["board", "commands", 11600, 12300],
  ],
);
assert.equal(fixture.poster, 7800);
const browser = await chromium.launch();
try {
  for (const width of [1088, 328]) {
    const page = await browser.newPage({
      viewport: { width, height: 640 },
      deviceScaleFactor: 2,
    });
    await page.goto("file://" + resolve("foreman-matched.html"));
    const slider = page.getByRole("slider");
    const worker = page.getByText("site-commands", { exact: true }).first();
    await worker.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const text = await worker.evaluate((e) => ({
      font: parseFloat(getComputedStyle(e).fontSize),
      height: e.getBoundingClientRect().height,
      rawHeight: e.offsetHeight,
      scale: e.closest("svg").getScreenCTM().a,
    }));
    console.log({ width, text });
    assert.equal(await slider.inputValue(), "7800");
    await page.screenshot({
      path: "captures/foreman-matched.cinegram." + width + ".png",
    });
    for (const [time, status] of [
      [7090, "Update commands"],
      [7100, "Needs an answer"],
      [7800, "Needs an answer"],
      [11600, "Needs an answer"],
      [12300, "Update commands"],
    ]) {
      await slider.fill(String(time));
      const expected = fixture.persistent
        .filter((p) => p.start <= time && time < p.end)
        .map((p) => p.label);
      assert.ok(expected.includes(status));
      if (time === 11600) assert.ok(expected.includes("Answer received"));
      for (const label of expected)
        await page
          .getByText(label, { exact: true })
          .first()
          .waitFor({ timeout: 2000 });
      console.log(time, expected.join(" | "));
    }
    for (const [name, t] of [
      ["Claude answers", "10900"],
      ["Foreman holds", "6400"],
    ]) {
      await page
        .getByRole("button", { name: new RegExp("^" + name) })
        .press("Enter");
      assert.equal(await slider.inputValue(), t);
      console.log(name, "Enter", t);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
