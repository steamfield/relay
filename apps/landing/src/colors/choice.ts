/** What a reader's changes make of a set of colors, and how the result is written down. */
import type { Colors, Mode, Role } from "./palettes";

/** The roles the guide gives a control each, in their order on the page. */
export const editedRoles = ["action", "store", "later", "line"] as const satisfies readonly Role[];

/** One role changed in the theme on screen. */
export type Change = { mode: Mode; role: Role; value: string };

/**
 * Sets a role in one theme. Relay warns about a role that only one theme has, so the other theme gets
 * the color it shows now, unless it has one of its own.
 *
 * @param shownInOther The color the role has in the other theme when `colors` doesn't set it.
 */
export function withChange(
  colors: Colors,
  { mode, role, value }: Change,
  shownInOther: string,
): Colors {
  const other = mode === "light" ? "dark" : "light";
  const kept = colors[other]?.[role] ?? shownInOther;
  return {
    light: { ...colors.light },
    dark: { ...colors.dark },
    [mode]: { ...colors[mode], [role]: value.trim() },
    [other]: { ...colors[other], [role]: kept },
  };
}

/** Writes colors as the `colors` object of the guide's examples, one role to a line. */
export function printColors(colors: Colors): string {
  const themes = (["light", "dark"] as const).flatMap((mode) => {
    const roles = Object.entries(colors[mode] ?? {});
    if (roles.length === 0) return [];
    return [`  ${mode}: {`, ...roles.map(([role, color]) => `    ${role}: '${color}',`), "  },"];
  });
  if (themes.length === 0) return "const colors = {}";
  return ["const colors = {", ...themes, "}"].join("\n");
}
