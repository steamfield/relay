/**
 * Eases a diagram from one view's height to the next one's, for a diagram whose views each have their
 * own. At rest it leaves nothing behind, so the diagram is as tall as what is in it.
 */
import { find } from "../dom/find";
import { withMotion } from "../motion/tools";

/** Close to Relay's own zoom between two views, so both end together. */
const EASE_SECONDS = 0.5;

/** Hides what is taller than the diagram for now, without cutting focus rings off at its sides. */
const CLIPPED = "overflow-y-clip";

const heightOf = (element: Element) => element.getBoundingClientRect().height;

/** How tall the diagram is with nothing holding it. Relay's zoom animates its root's height too. */
function ownHeight(host: HTMLElement, root: HTMLElement): number {
  // An important value wins over a running animation without stopping it.
  root.style.setProperty("height", "auto", "important");
  const height = heightOf(host);
  root.style.removeProperty("height");
  return height;
}

/**
 * Follows the views that open in `host`, for the life of the page. With reduced motion the height
 * changes at once.
 *
 * @param label Names the section in the error logged when GSAP fails to load.
 * @throws {Error} When `host` has no published diagram in it.
 */
export function easeHeight(host: HTMLElement, label: string): void {
  const root = find(host, "[data-relay-root]");

  withMotion(label, ({ gsap }) => {
    let easing: gsap.core.Tween | undefined;
    let shown = heightOf(host);
    // It reports after layout, so while a view opens this is still the height the reader last saw.
    const observer = new ResizeObserver(() => {
      shown = heightOf(host);
    });

    function settle() {
      easing?.kill();
      easing = undefined;
      host.classList.remove(CLIPPED);
      host.style.removeProperty("height");
    }

    function ease() {
      const from = shown;
      settle();
      const to = ownHeight(host, root);
      if (Math.abs(to - from) < 1) return;
      const width = host.clientWidth;
      host.classList.add(CLIPPED);
      easing = gsap.fromTo(
        host,
        { height: from },
        {
          height: to,
          duration: EASE_SECONDS,
          ease: "power2.inOut",
          // At another width the view has another height, so there is nothing left to ease to.
          onUpdate: () => {
            if (host.clientWidth !== width) settle();
          },
          onComplete: settle,
        },
      );
    }

    observer.observe(host);
    root.addEventListener("relay-view", ease);
    return () => {
      observer.disconnect();
      root.removeEventListener("relay-view", ease);
      settle();
    };
  });
}
