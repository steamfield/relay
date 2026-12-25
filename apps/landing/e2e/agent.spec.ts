/** The agent's session in the guide for agents: what it says, the drawing that follows it, and who has control. */
import AxeBuilder from "@axe-core/playwright";
import { type Page, test as unguarded } from "@playwright/test";
import { jumpTo, setTabHidden } from "./support/diagram";
import { footerTop, heightSettles, pastTheEdge, watchShift } from "./support/measure";
import { expect, test } from "./support/test";

const GUIDE = "/docs/agents/";
/** The session's script. Astro asks for it again with a query when the first request fails. */
const SESSION_SCRIPT = /\/AgentSession\.[^/]*\.js(\?|$)/;
/** Longer than the whole session, in milliseconds. */
const WHOLE_SESSION = 90_000;

const demo = (page: Page) => page.locator("[data-agent-demo]");
const transcript = (page: Page) => demo(page).getByRole("group", { name: "Agent’s session" });
const button = (page: Page, name: string) => demo(page).getByRole("button", { name, exact: true });
/** The words drawn on the diagram's parts, without its legend. */
const drawn = (page: Page) =>
  demo(page)
    .locator(".relay-map svg:visible [data-node]")
    .evaluateAll((parts) => parts.map((part) => part.textContent).join(" "));

const request = "Show what happens when the bank times out";
const mistake = "docs/checkout.md:22 error E_REFERENCE Unknown node banks.";
const firstReply = "The drawing now shows the order waiting while Payments tries the bank again.";
const lastReply = "Orders now says what it is waiting for: the payment.";

/** Opens the guide with its clock held, scrolled to the session and with its controls there. */
async function openHeld(page: Page) {
  await page.clock.install();
  await page.goto(GUIDE);
  await jumpTo(demo(page));
  await expect(button(page, "Request 1")).toBeVisible();
}

/** Lets time pass until `done` holds. */
async function playUntil(page: Page, done: () => Promise<boolean>) {
  await expect
    .poll(
      async () => {
        await page.clock.runFor(250);
        return done();
      },
      { intervals: [20], timeout: 25_000 },
    )
    .toBe(true);
}

/** How faint the faintest thing said so far is: 1 when all of it has arrived. */
const faintest = (page: Page) =>
  transcript(page)
    .locator("[data-part=turns] > *")
    .evaluateAll((said) => Math.min(...said.map((one) => Number(getComputedStyle(one).opacity))));

const says = (page: Page, text: string) => async () =>
  (await transcript(page).textContent())?.includes(text) ?? false;

test("the session plays once, and the drawing follows each edit that Relay can draw", async ({
  page,
}) => {
  await openHeld(page);
  await playUntil(page, says(page, mistake));
  await expect(transcript(page)).not.toContainText(firstReply);
  // The file has a mistake in it, so this is still the plain flowchart.
  expect(await drawn(page)).not.toContain("Waiting");
  expect(await drawn(page)).toContain("Payments");

  await playUntil(page, says(page, firstReply));
  expect(await drawn(page)).toContain("Open");

  await playUntil(page, says(page, lastReply));
  expect(await drawn(page)).toContain("For the payment");
  expect(await drawn(page)).not.toContain("Open");
  await playUntil(page, () => button(page, "Watch again").isVisible());
  await page.clock.runFor(WHOLE_SESSION);
  await expect(button(page, "Watch again")).toBeVisible();
  await expect(transcript(page)).toContainText(request);
});

test("going back to a request brings back the transcript and the drawing of that moment", async ({
  page,
}) => {
  await openHeld(page);
  await playUntil(page, () => button(page, "Watch again").isVisible());
  expect(await drawn(page)).toContain("For the payment");

  await button(page, "Request 2").click();
  await expect(button(page, "Request 2")).toHaveAttribute("aria-current", "step");
  await expect(transcript(page)).not.toContainText(lastReply);
  await expect.poll(() => drawn(page)).toContain("Open");

  await button(page, "Request 1").click();
  await expect(button(page, "Request 1")).toHaveAttribute("aria-current", "step");
  await expect(transcript(page)).not.toContainText(mistake);
  await expect.poll(() => drawn(page)).not.toContain("Waiting");
  await expect(button(page, "Pause")).toBeVisible();
});

test("going back while the parts are moving leaves every part in its place", {
  tag: "@desktop",
}, async ({ page }) => {
  const places = () =>
    demo(page)
      .locator(".relay-map svg:visible")
      .evaluate((svg) => {
        const origin = svg.getBoundingClientRect();
        return [...svg.querySelectorAll<SVGGElement>("[data-node]")].map((part) => {
          const box = part.querySelector(".face")?.getBoundingClientRect() ?? new DOMRect();
          const at = [box.left - origin.left, box.top - origin.top, box.width, box.height];
          return [part.dataset.node, ...at.map(Math.round)];
        });
      });
  await openHeld(page);
  await playUntil(page, says(page, mistake));
  await page.clock.runFor(2000);
  const plain = await places();
  expect(plain).toHaveLength(6);
  // The first frames of the movement into the corrected drawing.
  await playUntil(page, async () => (await drawn(page)).includes("Waiting"));
  await button(page, "Request 1").click();
  await page.clock.runFor(2000);
  expect(await places()).toEqual(plain);
});

test.describe("while it is out of sight", { tag: "@desktop" }, () => {
  test("the session stays finished, and starts once enough of it shows", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 300 });
    await page.clock.install();
    await page.goto(GUIDE);
    await expect(button(page, "Play")).toBeAttached();
    await page.clock.runFor(WHOLE_SESSION);
    await expect(transcript(page)).toContainText(lastReply);
    await expect(button(page, "Play")).toBeAttached();
    await jumpTo(demo(page));
    await playUntil(page, () => button(page, "Pause").isVisible());
    await expect(transcript(page)).not.toContainText(lastReply);
  });

  for (const [how, leave, comeBack] of [
    [
      "scrolled away",
      (page: Page) => jumpTo(page.getByRole("contentinfo")),
      (page: Page) => jumpTo(demo(page)),
    ],
    [
      "in a background tab",
      (page: Page) => setTabHidden(page, true),
      (page: Page) => setTabHidden(page, false),
    ],
  ] as const)
    test(`the session waits when it is ${how}`, async ({ page }) => {
      await openHeld(page);
      await playUntil(page, says(page, request));
      await leave(page);
      await expect(button(page, "Play")).toBeAttached();
      await page.clock.runFor(WHOLE_SESSION);
      await expect(transcript(page)).not.toContainText(firstReply);
      await comeBack(page);
      await playUntil(page, says(page, firstReply));
    });
});

test("on a phone the session plays while its transcript shows, with the drawing still below", {
  tag: "@desktop",
}, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto(GUIDE);
  // The session may be in view already, and playing.
  await expect(button(page, "Request 1")).toBeAttached();
  // The transcript's last line is at the window's lower edge.
  await demo(page)
    .locator("[data-part=window]")
    .evaluate((box) => box.scrollIntoView({ block: "end", behavior: "instant" }));
  await playUntil(page, says(page, firstReply));
});

test("using the drawing pauses the session, and Play goes on from there", async ({ page }) => {
  await openHeld(page);
  await playUntil(page, says(page, firstReply));
  await demo(page).getByRole("button", { name: "Play from start" }).click();
  await expect(button(page, "Play")).toBeVisible();
  await page.clock.runFor(WHOLE_SESSION);
  await expect(transcript(page)).not.toContainText(lastReply);
  await button(page, "Play").click();
  await playUntil(page, says(page, lastReply));
});

test("text that is still fading in when the session pauses arrives in full", {
  tag: "@desktop",
}, async ({ page }) => {
  await openHeld(page);
  await page.addStyleTag({
    content: "[data-part=turns] > * { animation-duration: 3s !important }",
  });
  await playUntil(page, says(page, request));
  await button(page, "Pause").click();
  expect(await faintest(page)).toBeLessThan(1);
  await expect.poll(() => faintest(page)).toBe(1);
});

test("a session the reader paused stays paused when they come back to it", {
  tag: "@desktop",
}, async ({ page }) => {
  await openHeld(page);
  await playUntil(page, says(page, request));
  await button(page, "Pause").click();
  await jumpTo(page.getByRole("contentinfo"));
  await page.clock.runFor(1000);
  await jumpTo(demo(page));
  await page.clock.runFor(WHOLE_SESSION);
  await expect(button(page, "Play")).toBeVisible();
  await expect(transcript(page)).not.toContainText(firstReply);
});

test("a late session doesn't start over a drawing the reader is already using", {
  tag: "@desktop",
}, async ({ page }) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(SESSION_SCRIPT, async (route) => {
    await released;
    await route.continue();
  });
  await page.goto(GUIDE);
  const next = demo(page).getByRole("button", { name: "Next step" });
  await next.click();
  await expect(demo(page).getByText("Step 3 of 3")).toBeVisible();
  release();
  await expect(button(page, "Play")).toBeVisible();
  await expect(demo(page).getByText("Step 3 of 3")).toBeVisible();
  await expect(transcript(page)).toContainText(lastReply);
  await button(page, "Request 1").click();
  await expect(transcript(page)).not.toContainText(lastReply);
  await expect.poll(() => drawn(page)).not.toContain("Waiting");
});

for (const reducedMotion of ["no-preference", "reduce"] as const)
  test(`the finished session is there before its scripts, which move nothing, with motion ${reducedMotion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*.js", async (route) => {
      await released;
      await route.continue();
    });
    const shift = await watchShift(page);
    const below = page.getByRole("heading", { name: "Install the skill" });
    const top = () => below.evaluate((at) => Math.round(at.getBoundingClientRect().top + scrollY));
    await page.goto(GUIDE, { waitUntil: "commit" });
    await expect(transcript(page)).toContainText(lastReply);
    expect(await drawn(page)).toContain("For the payment");
    await page.evaluate(() => document.fonts.ready);
    const before = await top();
    release();
    await expect(demo(page).locator("[data-agent-live]")).toBeVisible();
    await jumpTo(demo(page));
    if (reducedMotion === "no-preference") {
      await expect(button(page, "Pause")).toBeVisible();
      expect(await top()).toBe(before);
      await button(page, "Request 2").click();
    }
    await expect.poll(() => drawn(page)).toContain("Waiting");
    expect(await top()).toBe(before);
    expect(await shift()).toBeLessThan(0.02);
  });

for (const width of [320, 375, 480])
  test(`under reduced motion the scripts move nothing in a ${width} px window`, {
    tag: "@desktop",
  }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 800 });
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*.js", async (route) => {
      await released;
      await route.continue();
    });
    await page.goto(GUIDE, { waitUntil: "commit" });
    await expect(page.getByRole("contentinfo")).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    const before = await footerTop(page);
    release();
    await jumpTo(demo(page));
    await expect(demo(page).locator("[data-agent-live]")).toBeVisible();
    await heightSettles(page);
    expect(await footerTop(page)).toBe(before);
  });

test("under reduced motion the session stays finished and its drawing can be used", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(GUIDE);
  await jumpTo(demo(page));
  await expect(demo(page).locator("[data-agent-live]")).toBeVisible();
  await demo(page).getByRole("button", { name: "Next step" }).click();
  await expect(demo(page).getByText("Step 3 of 3")).toBeVisible();
  await expect(transcript(page)).toContainText(mistake);
  await expect(transcript(page)).toContainText(lastReply);
  await expect(button(page, "Play")).toHaveCount(0);
  await expect(button(page, "Request 1")).toHaveCount(0);
});

test("motion turned off partway shows the finished session, and turned on again doesn't restart it", {
  tag: "@desktop",
}, async ({ page }) => {
  await openHeld(page);
  await playUntil(page, says(page, mistake));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(transcript(page)).toContainText(lastReply);
  await expect.poll(() => drawn(page)).toContain("For the payment");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(button(page, "Request 1")).toBeVisible();
  await page.clock.runFor(5000);
  await expect(transcript(page)).toContainText(lastReply);
});

test("the session's code loads near it, and never on a page without it", {
  tag: "@desktop",
}, async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (asking) => requests.push(new URL(asking.url()).pathname));
  const asked = () => requests.filter((path) => path === "scroll" || SESSION_SCRIPT.test(path));
  const idle = () =>
    page.evaluate(() => new Promise<void>((done) => requestIdleCallback(() => done())));
  await page.goto("/docs/limits/");
  await idle();
  await page.setViewportSize({ width: 1440, height: 120 });
  await page.goto(GUIDE);
  await idle();
  requests.push("scroll");
  await jumpTo(demo(page));
  await expect.poll(asked).toEqual(["scroll", expect.stringMatching(SESSION_SCRIPT)]);
});

test("it fits a narrow phone and has no accessibility problems, playing or finished", async ({
  page,
}) => {
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).include("[data-agent-demo]").analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  };
  if ((page.viewportSize()?.width ?? 0) < 600)
    await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(GUIDE);
  await jumpTo(demo(page));
  await expect(button(page, "Pause")).toBeVisible();
  await expect(transcript(page).getByText(mistake)).toBeVisible({ timeout: 30_000 });
  await button(page, "Pause").click();
  await expect.poll(() => faintest(page)).toBe(1);
  expect(await pastTheEdge(page)).toBe(0);
  await check();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(transcript(page)).toContainText(lastReply);
  expect(await pastTheEdge(page)).toBe(0);
  await check();
});

test.describe("without scripts", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("the finished session, its drawing and the steps in words are there", async ({ page }) => {
    await page.goto(GUIDE);
    await expect(transcript(page)).toContainText(request);
    await expect(transcript(page)).toContainText(mistake);
    await expect(transcript(page)).toContainText(lastReply);
    expect(await drawn(page)).toContain("For the payment");
    await expect(
      demo(page).getByText("A minute later the retry goes through", { exact: true }),
    ).toBeVisible();
    await expect(demo(page).getByRole("button")).toHaveCount(0);
  });
});

// The page logs what this one runs into, which the shared `test` would refuse.
unguarded(
  "without the session's code it stays finished, and says why once",
  {
    tag: "@desktop",
  },
  async ({ page }) => {
    const logged: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") logged.push(message.text());
    });
    await page.route(SESSION_SCRIPT, (route) => route.abort());
    await page.goto(GUIDE);
    const ours = () => logged.filter((text) => !text.startsWith("Failed to load resource"));
    await expect
      .poll(ours)
      .toEqual([expect.stringMatching(/^The agent's session can't be played/)]);
    await expect(transcript(page)).toContainText(lastReply);
    expect(await drawn(page)).toContain("For the payment");
    await expect(button(page, "Request 1")).toHaveCount(0);
  },
);
