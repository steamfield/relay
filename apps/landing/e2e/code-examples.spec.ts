/** Every Relay example on the site can be copied, and opens in Playground in a tab of its own. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Locator, type Page, test as unguarded } from "@playwright/test";
import { pastTheEdge } from "./support/measure";
import { openedBy, sourceIn } from "./support/playground";
import { expect, test } from "./support/test";

const OPEN = "Open in Playground (opens in a new tab)";
const guides = join(import.meta.dirname, "../../../docs");

const section = (page: Page, name: string) => page.getByRole("region", { name });
/** Presses Copy in `example` and returns what was copied. */
async function copiedFrom(example: Locator): Promise<string> {
  const page = example.page();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await example.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(example.getByRole("button", { name: "Copied" })).toBeVisible();
  return (await page.evaluate(() => navigator.clipboard.readText())).trimEnd();
}
const compare = (page: Page) => section(page, "The same file, drawn by Mermaid and by Relay");
const start = (page: Page) => section(page, "Try it with your own diagram");

/** Each place on the landing page with a file to read, how to get there, and what has to arrive. */
const places = [
  {
    name: "the flowchart drawn by both, with the diagram inside Payments",
    example: (page: Page) =>
      compare(page).getByRole("figure", { name: "The Markdown for both drawings" }),
    source:
      /^```mermaid\nflowchart LR\n {2}shop\[Shop\][\s\S]*mail done "Sent"\n```\n\n```mermaid\nflowchart LR\n {2}orders\[Orders\] --> charge[\s\S]*```$/,
  },
  {
    name: "the sequence drawn by both",
    show: (page: Page) => compare(page).getByRole("radio", { name: "Sequence" }).check(),
    example: (page: Page) =>
      compare(page).getByRole("figure", { name: "The Markdown for both drawings" }),
    source: /^```mermaid\nsequenceDiagram\n[\s\S]*Declined\n {2}end\n```$/,
  },
  {
    name: "the plain flowchart",
    example: (page: Page) => start(page).getByRole("figure", { name: /^A Mermaid flowchart/ }),
    source: /^```mermaid\nflowchart LR\n {2}customer[\s\S]*visits\n```$/,
  },
  {
    name: "the plain sequence",
    show: (page: Page) => start(page).getByRole("radio", { name: "Sequence" }).check(),
    example: (page: Page) => start(page).getByRole("figure", { name: /^A Mermaid sequence/ }),
    source: /^```mermaid\nsequenceDiagram\n[\s\S]*\n```$/,
  },
  {
    name: "the file in VS Code, with its words",
    show: (page: Page) => page.getByRole("tab", { name: "VS Code" }).click(),
    example: (page: Page) => page.getByRole("figure", { name: "checkout.md" }),
    source: /^# Checkout\n\nAn order is saved first[\s\S]*checkout\.payments[\s\S]*$/,
  },
];

test.describe("on the landing page", { tag: "@desktop" }, () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const { name, show, example, source } of places)
    test(`${name} is copied whole, and Playground gets the same`, async ({ page }) => {
      await page.goto("/");
      await show?.(page);
      const copied = await copiedFrom(example(page));
      expect(copied).toMatch(source);

      const playground = await openedBy(page, example(page).getByRole("link", { name: OPEN }));
      await expect(sourceIn(playground)).toHaveValue(new RegExp(`^${escaped(copied)}\\n?$`));
      await expect(playground.locator("[data-pg=status][data-state=ready]")).toBeAttached();
    });

  test("the first button opens the checkout playing beside it", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("link", { name: "Open the playground" }).first();
    const playground = await openedBy(page, button);
    await expect(sourceIn(playground)).toHaveValue(/shop\[Shop\][\s\S]*%%@view checkout\.payments/);
  });

  test("the file a visitor writes goes along, and so does a revision they pick", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByText("Write it yourself").click();
    const file = page.getByRole("textbox", { name: "checkout.md" });
    const link = page.locator("[data-write-file]").getByRole("link", { name: OPEN });
    const whole = await link.getAttribute("href");
    await page.getByRole("button", { name: "Flowchart", exact: true }).click();
    await expect(link).not.toHaveAttribute("href", whole ?? "");
    await expect(file).not.toHaveValue(/%%@/);
    const picked = await file.inputValue();
    await expect(sourceIn(await openedBy(page, link))).toHaveValue(picked);

    const before = await link.getAttribute("href");
    await file.fill(picked.replace("Shop", "Market"));
    await expect(link).not.toHaveAttribute("href", before ?? "");
    await expect(sourceIn(await openedBy(page, link))).toHaveValue(/shop\[Market\]/);
  });

  test("a kind of diagram is copied as the visitor left it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Pie", exact: true }).click();
    const panel = page.getByRole("tabpanel", { name: "Pie", exact: true });
    const edited = 'pie\n  "Tea" : 3\n  "Cocoa" : 5';
    await panel.getByRole("textbox").fill(edited);
    expect(await copiedFrom(panel)).toBe(edited);
  });

  test("a press that comes before the new link is made takes the last edit along", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByText("Write it yourself").click();
    const file = page.getByRole("textbox", { name: "checkout.md" });
    const link = page.locator("[data-write-file]").getByRole("link", { name: OPEN });
    await expect(file).toBeEditable();
    const before = await link.getAttribute("href");
    const [playground, pressedOn] = await Promise.all([
      page.context().waitForEvent("page"),
      link.evaluate((open: HTMLAnchorElement) => {
        const box = document.querySelector<HTMLTextAreaElement>("[data-write-file] textarea");
        if (!box) throw new Error("There is no file.");
        const write = (part: string) => {
          box.value = `\`\`\`mermaid\nflowchart LR\n  tea --> ${part}\n\`\`\``;
          box.dispatchEvent(new InputEvent("input", { bubbles: true }));
        };
        write("coffee");
        const held = open.getAttribute("href");
        open.click();
        write("cocoa");
        return held;
      }),
    ]);
    expect(pressedOn).toBe(before);
    await expect(sourceIn(playground)).toHaveValue(/tea --> cocoa/);
  });

  test("an emptied file opens Playground itself, not what was there before", async ({ page }) => {
    await page.goto("/");
    await page.getByText("Write it yourself").click();
    const link = page.locator("[data-write-file]").getByRole("link", { name: OPEN });
    await page.getByRole("textbox", { name: "checkout.md" }).fill("");
    await expect(link).toHaveAttribute("href", "/playground/");
  });
});

test.describe("in the docs", { tag: "@desktop" }, () => {
  test("every diagram and every file with one opens in Playground, and other code only copies", async ({
    page,
  }) => {
    await page.goto("/docs/getting-started/");
    const article = page.getByRole("article");
    await expect(article.getByRole("link", { name: OPEN })).toHaveCount(2);
    const shell = article.locator("pre[data-language=sh]").first().locator("..");
    await expect(shell.getByRole("button", { name: "Copy", exact: true })).toBeVisible();
    await expect(shell.getByRole("link")).toHaveCount(0);

    const file = article.locator("pre[data-language=markdown]");
    const text = (await file.textContent())?.trimEnd() ?? "";
    expect(text).toMatch(/^# Checkout\n\n```mermaid\n/);
    expect(await copiedFrom(file.locator(".."))).toBe(text);
    const link = file.locator("..").getByRole("link", { name: OPEN });
    await expect(sourceIn(await openedBy(page, link))).toHaveValue(text);
  });

  test("no guide shows a diagram's source without the link", async ({ page }) => {
    const names = readdirSync(guides).filter(
      (name) =>
        name.endsWith(".md") &&
        /^(?:`{3,}|~{3,}) *mermaid/m.test(readFileSync(join(guides, name), "utf8")),
    );
    expect(names.length).toBeGreaterThan(3);
    for (const name of names) {
      await page.goto(`/docs/${name.replace(".md", "")}/`);
      const sources = page
        .getByRole("article")
        .locator(
          ":is(pre, [data-docs-editor]):is([data-language=mermaid], [data-language=markdown])",
        );
      expect(await sources.count(), name).toBeGreaterThan(0);
      const bare = await sources.evaluateAll((all) =>
        all
          .filter((source) => {
            const box = source.closest("[data-docs-editor], [data-docs-example]");
            return !box?.querySelector("a[href*='#playground/']");
          })
          .map((source) => source.textContent),
      );
      expect(bare, name).toEqual([]);
    }
  });

  test("the reader's document goes along as the visitor left it", async ({ page }) => {
    await page.goto("/docs/reader/");
    const demo = page.locator("[data-reader-demo]");
    const file = demo.getByRole("textbox", { name: "refunds.md" });
    const link = demo.getByRole("link", { name: OPEN });
    await expect(file).toBeEditable();
    const before = await link.getAttribute("href");
    await file.fill(`${await file.inputValue()}\n\nAsk the help desk.`);
    await expect(link).not.toHaveAttribute("href", before ?? "");
    expect(await copiedFrom(demo)).toBe(await file.inputValue());
    await expect(sourceIn(await openedBy(page, link))).toHaveValue(/Ask the help desk\.$/);
  });
});

// The page logs the refusal, which the shared `test` would not allow.
unguarded(
  "where the browser refuses the clipboard, copying the selected lines gives the whole file",
  { tag: "@desktop" },
  async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("Refused"));
    });
    await page.goto("/");
    const example = compare(page).getByRole("figure", { name: "The Markdown for both drawings" });
    await example.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(example.getByRole("button", { name: "Selected, copy it yourself" })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+c");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.trimEnd()).toMatch(places[0]?.source ?? /^$/);
  },
);

for (const width of [320, 390])
  test(`the two actions stay side by side at ${width} px`, { tag: "@desktop" }, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/docs/getting-started/");
    const example = page.getByRole("article").locator("[data-docs-editor]").first();
    const copy = example.getByRole("button", { name: "Copy", exact: true });
    const link = example.getByRole("link", { name: OPEN });
    await expect(copy).toBeVisible();
    expect((await copy.boundingBox())?.y).toBe((await link.boundingBox())?.y);
    expect(await pastTheEdge(page)).toBe(0);
  });

test.describe("without scripts", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("the links are there, and no Copy button is dead", async ({ page }) => {
    for (const path of ["/", "/docs/getting-started/"]) {
      await page.goto(path);
      const link = page.getByRole("link", { name: OPEN }).first();
      await expect(link).toHaveAttribute("href", /^\/playground\/#playground\/v1\/./);
      await expect(page.getByRole("button", { name: "Copy", exact: true })).toHaveCount(0);
    }
  });
});

/** Text as it has to be written inside a regular expression. */
function escaped(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}
