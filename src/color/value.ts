/** Reads a CSS color, and does the arithmetic Relay needs on it. Colors go in and out as `#rrggbb`. */

/**
 * Reads hex, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `transparent` or a CSS name.
 *
 * @param behind - What a see-through color is laid over. Without it, a see-through color is refused.
 * @returns Undefined for anything else, `var()` and `url()` included.
 */
export function readColor(written: string, behind?: string): string | undefined {
  throw new Error('not implemented')
}

/** Mixes two colors. A `share` of 0 is all `a`, and 1 is all `b`. */
export function mix(a: string, b: string, share: number): string {
  throw new Error('not implemented')
}

/** Returns the WCAG contrast ratio between two colors, from 1 to 21. */
export function contrast(a: string, b: string): number {
  throw new Error('not implemented')
}
