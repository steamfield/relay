/**
 * The CSS variables Relay publishes a drawing's colors as: `--relay-light-store` and the like, one set for
 * each theme. Changing them recolors a drawing in place, so a story goes on playing.
 */
import type { Mode, Role } from "./palettes";

const PUBLISHED = /style="(--relay-(?:light|dark)-[^"]*)"/;
const NAME = /^--relay-(?:light|dark)-/;

/**
 * Finds the variables in a figure published with `colors`.
 * @throws {Error} When the figure has none.
 */
export function variablesIn(html: string): string {
  const variables = PUBLISHED.exec(html)?.[1];
  if (!variables) throw new Error("Relay published this figure without its color variables.");
  return variables;
}

/** Puts one set of variables on a drawing's root in place of the set it has. */
export function recolor({ style }: HTMLElement, variables: string): void {
  for (const name of [...style].filter((name) => NAME.test(name))) style.removeProperty(name);
  for (const declaration of variables.split(";")) {
    const [name, color] = declaration.split(":");
    if (name && color) style.setProperty(name, color);
  }
}

/**
 * Reads the color a role has in one theme, as `#rrggbb`, whatever way it was written.
 * @throws {Error} When the variables have no such role.
 */
export function colorOf(variables: string, mode: Mode, role: Role): string {
  const start = `--relay-${mode}-${role}:`;
  const found = variables.split(";").find((declaration) => declaration.startsWith(start));
  if (!found) throw new Error(`Relay published no ${mode} color for ${role}.`);
  return found.slice(start.length);
}
