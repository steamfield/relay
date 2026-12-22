/**
 * When a demo may play: once enough of it has been in view and its section's entrance is over, and
 * then only while enough of it stays in view in a visible tab.
 *
 * The entrance is `@steamfield/ui/reveal`'s: the nearest `[data-reveal]` ancestor gets
 * `data-revealed`, and its children transition in. Nothing starts hidden when the reveal gate
 * (`data-motion-ready` on `<html>`) is off, so then there is no entrance to wait for.
 */

/** What the demo's surroundings allow right now. */
export type Stage = {
  /** It has been seen, and its entrance is over. Stays true once set. */
  ready: boolean;
  offscreen: boolean;
  /** The tab is in the background. */
  hidden: boolean;
};

/** Share of the demo that counts as in view, or of the viewport for a demo taller than it. */
const IN_VIEW_SHARE = 0.5;

/** Often enough to notice a tall demo that covers half the viewport but not half of itself. */
const THRESHOLDS = Array.from({ length: 21 }, (_, step) => step / 20);

function enoughInView(entry: IntersectionObserverEntry): boolean {
  const viewport = entry.rootBounds?.height ?? innerHeight;
  return (
    entry.isIntersecting &&
    (entry.intersectionRatio >= IN_VIEW_SHARE ||
      entry.intersectionRect.height >= viewport * IN_VIEW_SHARE)
  );
}

function gateOn(): boolean {
  return document.documentElement.hasAttribute("data-motion-ready");
}

/** Resolves once the section is revealed, or once the gate comes off and no reveal will follow. */
function whenRevealed(section: Element, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const settled = () => section.hasAttribute("data-revealed") || !gateOn();
    if (settled()) return resolve();
    const observer = new MutationObserver(() => {
      if (!settled()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(section, { attributes: true, attributeFilter: ["data-revealed"] });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion-ready"],
    });
    signal.addEventListener("abort", () => observer.disconnect(), { once: true });
  });
}

/** Resolves on the frame after the browser has applied pending style changes. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

async function whenEntranceEnded(host: Element, signal: AbortSignal): Promise<void> {
  const section = host.closest("[data-reveal]");
  if (!section) return;
  await whenRevealed(section, signal);
  if (!gateOn()) return;
  // The transitions start on the style pass after the attribute lands.
  await nextFrame();
  const entrances = section
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSTransition);
  // A transition the browser cancels (its element removed or restyled) has ended too.
  await Promise.all(entrances.map((animation) => animation.finished.catch(() => undefined)));
}

/** Reports the stage whenever it changes. Returns the function that stops watching. */
export function watchStage(host: HTMLElement, onChange: (stage: Stage) => void): () => void {
  const watching = new AbortController();
  const { signal } = watching;
  let seen = false;
  let entered = false;
  let offscreen = true;
  const report = () => {
    if (signal.aborted) return;
    onChange({
      ready: seen && entered,
      offscreen,
      hidden: document.visibilityState === "hidden",
    });
  };

  whenEntranceEnded(host, signal).then(() => {
    entered = true;
    report();
  });
  const observer = new IntersectionObserver(
    (entries) => {
      const latest = entries.at(-1);
      if (!latest) return;
      offscreen = !enoughInView(latest);
      if (!offscreen) seen = true;
      report();
    },
    { threshold: THRESHOLDS },
  );
  observer.observe(host);
  document.addEventListener("visibilitychange", report, { signal });
  return () => {
    watching.abort();
    observer.disconnect();
  };
}
