/** The colors of the docs site in the example, a blue page with orange links. It is not Relay's page. */
import { palettes } from "../../colors/palettes";

const { light, dark } = palettes.blue.colors;

const both = (role: keyof typeof light) => `light-dark(${light[role]}, ${dark[role]})`;

/** The `style` that puts the page's utilities in the site's colors, for everything inside an element. */
export const siteStyle = [
  `--color-relay-paper: ${both("paper")}`,
  `--color-relay-ink: ${both("ink")}`,
  `--color-relay-stroke: ${both("line")}`,
  `--color-relay-action: ${both("action")}`,
  `--color-relay-muted: ${both("ink")}`,
  `--color-wash: color-mix(in srgb, ${both("ink")} 9%, ${both("paper")})`,
].join("; ");
