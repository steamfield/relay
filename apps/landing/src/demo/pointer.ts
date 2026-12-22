/** Moves the drawn pointer to a control and presses it, for show. The script does what a press would. */
import type { MotionTools } from "../motion/tools";

export type Pointer = {
  /** The trip to `target` along a slight curve. It ends the moment the pointer goes down. */
  press: (target: Element) => gsap.core.Timeline;
  hide: () => void;
};

/**
 * Takes over the pointer drawn in `host`, which starts hidden.
 * @throws {Error} When `host` has no `Pointer.astro` in it.
 */
export function createPointer(tools: MotionTools, host: HTMLElement): Pointer {
  const { gsap } = tools;
  const arrow = host.querySelector<HTMLElement>("[data-pointer]");
  if (!arrow) throw new Error("The demo has no pointer to move.");

  let shown = false;
  const position = () => ({
    x: Number(gsap.getProperty(arrow, "x")),
    y: Number(gsap.getProperty(arrow, "y")),
  });

  /** The ring and the lift after a press. They play on while the script moves ahead. */
  function release() {
    const ripple = document.createElement("span");
    ripple.className =
      "absolute top-0 left-0 -mt-5 -ml-5 size-10 rounded-full border-2 border-action";
    arrow?.append(ripple);
    gsap.fromTo(
      ripple,
      { scale: 0.2, opacity: 1 },
      {
        scale: 1.2,
        opacity: 0,
        duration: 0.4,
        ease: "power2.out",
        onComplete: () => ripple.remove(),
      },
    );
  }

  return {
    press(target) {
      const frame = host.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const end = {
        x: box.left - frame.left + Math.min(box.width * 0.6, box.width - 20),
        y: box.top - frame.top + box.height * 0.6,
      };
      const start = shown
        ? position()
        : { x: Math.min(end.x + 150, frame.width - 30), y: end.y + 190 };
      const bend = { x: (start.x + end.x) / 2 + 40, y: (start.y + end.y) / 2 - 30 };
      shown = true;
      return gsap
        .timeline({ paused: true })
        .set(arrow, { ...start, scale: 1 })
        .to(arrow, { autoAlpha: 1, duration: 0.15 }, 0)
        .to(
          arrow,
          {
            motionPath: { path: [start, bend, end], curviness: 1.2 },
            duration: 0.5,
            ease: "power3.inOut",
          },
          0,
        )
        .to(arrow, { scale: 0.82, duration: 0.08 })
        .call(release);
    },
    hide() {
      shown = false;
      gsap.to(arrow, { autoAlpha: 0, duration: 0.2, delay: 0.15, overwrite: true });
    },
  };
}
