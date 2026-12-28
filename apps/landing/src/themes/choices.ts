/** What a reader has chosen in the themes guide, and the `theme` option that gives a site the same look. */
import type { Look, OwnTheme, Theme, ThemeName } from "@steamfield/relay/publish";
import type { examples } from "./examples";

/** The parts of a look a team can set. The print and the paper come with the theme. */
export type Details = Pick<Look, "corners" | "line" | "links" | "font">;
export type Detail = keyof Details;

export type Choice = {
  theme: ThemeName;
  /** What the theme has itself. */
  own: Details;
  details: Details;
  example: keyof typeof examples;
};

type Row<Field extends Detail> = {
  /** Names the row of choices. */
  legend: string;
  /** Every value and what the reader sees for it, in the order shown. */
  labels: { [Value in Details[Field]]: string };
  /** The end of "Redrawn", for a chosen label. */
  spoken: (label: string) => string;
};

const withThe = (noun: string) => (label: string) => `with ${label.toLowerCase()} ${noun}`;

/** The rows under the themes, in the order they are shown and printed. */
export const detailRows: { [Field in Detail]: Row<Field> } = {
  corners: {
    legend: "Corners",
    labels: { square: "Square", small: "Small", soft: "Soft" },
    spoken: withThe("corners"),
  },
  line: {
    legend: "Lines",
    labels: { fine: "Fine", regular: "Regular", heavy: "Heavy" },
    spoken: withThe("lines"),
  },
  links: {
    legend: "Links",
    labels: { fine: "Fine", regular: "Regular", heavy: "Heavy", track: "Track" },
    spoken: withThe("links"),
  },
  font: {
    legend: "Font",
    labels: { system: "System", bitter: "Bitter", rubik: "Rubik" },
    spoken: (label) => `in the ${label === "System" ? "system’s font" : `${label} font`}`,
  },
};

/** Every detail, in the order of the rows. */
export const detailNames = Object.keys(detailRows) as Detail[];

/** The choice of a theme as it comes. */
export const untouched = (theme: ThemeName, own: Details, example: Choice["example"]): Choice => ({
  theme,
  own,
  details: own,
  example,
});

/** Returns the `theme` option: the theme's name, or an object with only what differs from it. */
export function themeOption({ theme, own, details }: Choice): Theme {
  const changed = detailNames.filter((name) => details[name] !== own[name]);
  if (changed.length === 0) return theme;
  const picked: OwnTheme = { from: theme };
  return Object.assign(picked, Object.fromEntries(changed.map((name) => [name, details[name]])));
}

/** Writes the `theme` option the way the guide's examples do, ready to paste between other options. */
export function printTheme(choice: Choice): string {
  const option = themeOption(choice);
  if (typeof option === "string") return `theme: '${option}',`;
  const fields = Object.entries(option).map(([name, value]) => `  ${name}: '${value}',`);
  return ["theme: {", ...fields, "},"].join("\n");
}
