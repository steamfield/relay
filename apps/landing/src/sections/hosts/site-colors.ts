/** The manual borrows its colors and the dimensions of its controls from the published drawing. */
import { colorOf, variablesIn } from "../../colors/variables";

/** Returns the site's Tailwind tokens for both modes, including the theme's own color sample. */
export function siteStyle(html: string, own: string): string {
  const colors = variablesIn(html);
  const sample = variablesIn(own);
  const both = (role: Parameters<typeof colorOf>[2], source = colors) =>
    `light-dark(${colorOf(source, "light", role)}, ${colorOf(source, "dark", role)})`;
  const figure = html.match(/<figure [^>]+>/)?.[0] ?? "";
  const look = figure.match(/--relay-(?:font|name-line|name-radius):[^;"]+/g) ?? [];
  return [
    ...look,
    `--color-relay-paper:${both("paper")}`,
    `--color-relay-ink:${both("ink")}`,
    `--color-relay-stroke:${both("line")}`,
    `--color-relay-action:${both("action")}`,
    `--color-relay-muted:${both("ink")}`,
    "--color-wash:color-mix(in srgb,var(--color-relay-ink) 9%,var(--color-relay-paper))",
    ...(["store", "later", "action"] as const).map(
      (role) => `--sample-${role}:${both(role, sample)}`,
    ),
  ].join(";");
}
