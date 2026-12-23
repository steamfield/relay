/**
 * When a demo may play: once enough of it has been in view and its section's entrance is over, and
 * then only while enough of it stays in view in a visible tab.
 *
 * The entrance is `@steamfield/ui/reveal`'s: the nearest `[data-reveal]` ancestor gets
 * `data-revealed`, and its children transition in. Nothing starts hidden when the reveal gate
 * (`data-motion-ready` on `<html>`) is off, so then there is no entrance to wait for.
 */

import { shareToShow } from "../dom/in-view";

/** What the demo's surroundings allow right now. */
export type Stage = {
  /** It has been seen, and its entrance is over. Stays true once set. */
  ready: boolean;
  offscreen: boolean;
  /** The tab is in the background. */
  hidden: boolean;
};

/** Often enough to notice a tall demo that covers half the viewport but not half of itself. */
const THRESHOLDS = Array.from({ length: 21 }, (_, step) => step / 20);

function gateOn(): boolean {
  return document.documentElement.hasAttribute("data-motion-ready");
}

/** Resolves once the section is revealed, or once the gate comes off and no reveal will follow. */
function whenRevealed(section: Element): Promise<void> {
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
  });
}

/** Resolves on the frame after the browser has applied pending style changes. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

async function whenEntranceEnded(host: Element): Promise<void> {
  const section = host.closest("[data-reveal]");
  if (!section) return;
  await whenRevealed(section);
  if (!gateOn()) return;
  // The transitions start on the style pass after the attribute lands.
  await nextFrame();
  const entrances = section
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSTransition);
  // A transition the browser cancels (its element removed or restyled) has ended too.
  await Promise.all(entrances.map((animation) => animation.finished.catch(() => undefined)));
}

/** Reports the stage whenever it changes, for the life of the page. */
export function watchStage(host: HTMLElement, onChange: (stage: Stage) => void): void {
  let seen = false;
  let entered = false;
  let offscreen = true;
  const report = () => {
    onChange({
      ready: seen && entered,
      offscreen,
      hidden: document.visibilityState === "hidden",
    });
  };

  whenEntranceEnded(host).then(() => {
    entered = true;
    report();
  });
  let observer: IntersectionObserver | undefined;
  /** Watches for the exact share that has to show. A scroll can end right after it, before the next step. */
  const observe = () => {
    observer?.disconnect();
    // A hair less than the share, so that rounding can't leave the demo short of it.
    const enough = shareToShow(host.getBoundingClientRect().height, innerHeight) - 0.001;
    observer = new IntersectionObserver(
      (entries) => {
        const latest = entries.at(-1);
        if (!latest) return;
        const { height } = latest.boundingClientRect;
        offscreen = latest.intersectionRatio < enough - 1e-6 || !latest.isIntersecting;
        if (!offscreen) seen = true;
        report();
        if (Math.abs(shareToShow(height, innerHeight) - 0.001 - enough) > 1e-6) observe();
      },
      { threshold: [...THRESHOLDS, enough] },
    );
    observer.observe(host);
  };
  observe();
  // The share depends on the height of the window, and what shows of the demo can stay the same.
  addEventListener("resize", observe);
  document.addEventListener("visibilitychange", report);
}
