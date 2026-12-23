/** Measurements of the laid-out page that locators can't express. */
import type { Locator, Page } from "@playwright/test";

/** The smallest type drawn in a diagram, in CSS pixels after any scaling. */
export function smallestText(diagram: Locator): Promise<number> {
  return diagram.locator(".relay-map svg:visible").evaluate((svg) => {
    const scale = (svg as SVGSVGElement).getScreenCTM()?.a ?? 0;
    return Math.min(
      ...[...svg.querySelectorAll("text")].map(
        (text) => scale * Number.parseFloat(getComputedStyle(text).fontSize),
      ),
    );
  });
}

/** How much of a diagram's open view its box cuts off, so a reader would have to scroll sideways. */
export function hiddenWidth(diagram: Locator): Promise<number> {
  return diagram.locator(".relay-map:visible").evaluate((box) => box.scrollWidth - box.clientWidth);
}

/** How far any element reaches past the right edge, leaving out boxes that scroll by themselves. */
export function pastTheEdge(page: Page): Promise<number> {
  return page.evaluate(() => {
    const clipped = (element: Element) => {
      for (let at = element.parentElement; at && at !== document.body; at = at.parentElement)
        if (getComputedStyle(at).overflowX !== "visible") return true;
      return false;
    };
    const edge = document.documentElement.clientWidth;
    const reaches = [...document.body.querySelectorAll("*")]
      .filter((element) => element.checkVisibility({ visibilityProperty: true }))
      .filter((element) => element.getBoundingClientRect().width > 0 && !clipped(element))
      .map((element) => Math.floor(element.getBoundingClientRect().right - edge));
    return Math.max(0, ...reaches);
  });
}

/** How far down the page its footer starts, which changes when anything above it changes height. */
export function footerTop(page: Page): Promise<number> {
  return page
    .getByRole("contentinfo")
    .evaluate((footer) => footer.getBoundingClientRect().top + scrollY);
}

/** The empty room between the end of a drawing and the end of the box around it. */
export async function roomBelow(drawing: Locator, box: Locator): Promise<number> {
  const [inner, outer] = await Promise.all([drawing.boundingBox(), box.boundingBox()]);
  if (!inner || !outer) throw new Error("The drawing or its box isn't showing.");
  return outer.y + outer.height - (inner.y + inner.height);
}

type LayoutShift = PerformanceEntry & { value: number; hadRecentInput: boolean };

/** Records layout shift from before the first paint. Call before `goto`. */
export async function watchShift(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const total = { value: 0 };
    Object.assign(window, { shift: total });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as LayoutShift[])
        if (!entry.hadRecentInput) total.value += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  return () => page.evaluate(() => (window as unknown as { shift: { value: number } }).shift.value);
}

/** Resolves once the page's height has stayed the same for `ms`, so a late layout pass is over. */
export function heightSettles(page: Page, ms = 300): Promise<void> {
  return page.evaluate(
    (quiet) =>
      new Promise<void>((resolve) => {
        let timer = setTimeout(resolve, quiet);
        const observer = new ResizeObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            observer.disconnect();
            resolve();
          }, quiet);
        });
        observer.observe(document.body);
      }),
    ms,
  );
}

type Playback = { labels: string[]; tops: number[] };

/** Records every label the diagram's play button gets, and every height on the page it sits at. */
export async function watchPlayButton(diagram: Locator): Promise<() => Promise<Playback>> {
  const seen = await diagram.evaluateHandle((host) => {
    const labels = new Set<string>();
    const tops = new Set<number>();
    const look = () => {
      const button = [...host.querySelectorAll(".relay-play")].find(
        (candidate) => candidate.getClientRects().length > 0,
      );
      if (button) {
        labels.add(button.textContent ?? "");
        tops.add(Math.round(button.getBoundingClientRect().top + scrollY));
      }
      requestAnimationFrame(look);
    };
    look();
    return { labels, tops };
  });
  return () => seen.evaluate(({ labels, tops }) => ({ labels: [...labels], tops: [...tops] }));
}
