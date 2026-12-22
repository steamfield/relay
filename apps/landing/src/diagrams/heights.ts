/** Measures how tall a diagram gets over its story, to hold that room before it is needed. */
import type { StepTime } from "./times";

/** The CSS variable a diagram's map reads its least height from. */
export const MAP_HEIGHT = "--tallest-map";

/** A step can be taller as it starts than once its messages have arrived. */
export function sizeMoments(steps: readonly StepTime[]): number[] {
  return steps.flatMap(({ start, settleAt }) => [start + 1, settleAt]);
}

/** The tallest an element gets at any of the moments, or its height now when there are none. */
export function tallest(
  element: HTMLElement | null | undefined,
  moments: readonly number[],
  seek: (time: number) => void,
): number {
  const height = () => element?.offsetHeight ?? 0;
  if (moments.length === 0) return height();
  return Math.max(
    ...moments.map((time) => {
      seek(time);
      return height();
    }),
  );
}
