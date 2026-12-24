/** The colors of the docs site in the example: a blue page with orange links. It is not Relay's page. */
import type { PublishOptions } from "@steamfield/relay/publish";

type SiteColors = Required<Pick<NonNullable<PublishOptions["colors"]>, "light" | "dark">>;

/** The site's palette, as its owner would pass it to `publish`. */
export const siteColors = {
  light: {
    paper: "#e9f1fb",
    ink: "#14264d",
    line: "#5a6d94",
    action: "#a63c06",
    store: "#a9d68a",
    later: "#cbb8ff",
    gateway: "#6ea8e8",
    waiting: "#ffdc4a",
    done: "#1c6b36",
    failed: "#b0184a",
  },
  dark: {
    paper: "#101c3a",
    ink: "#e6eefc",
    line: "#8a9dc8",
    action: "#ffa873",
    store: "#3c6b2a",
    later: "#5c4a9c",
    gateway: "#4f8fd6",
    waiting: "#ffdc4a",
    done: "#8edb9d",
    failed: "#ff9ab4",
  },
} satisfies SiteColors;

const both = (role: keyof typeof siteColors.light) =>
  `light-dark(${siteColors.light[role]}, ${siteColors.dark[role]})`;

/** The `style` that puts the page's utilities in the site's colors, for everything inside an element. */
export const siteStyle = [
  `--color-relay-paper: ${both("paper")}`,
  `--color-relay-ink: ${both("ink")}`,
  `--color-relay-stroke: ${both("line")}`,
  `--color-relay-action: ${both("action")}`,
  `--color-relay-muted: ${both("ink")}`,
  `--color-wash: color-mix(in srgb, ${both("ink")} 9%, ${both("paper")})`,
].join("; ");
