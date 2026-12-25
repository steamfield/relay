/** Works out a ready palette's variables, so its button needs no compiler. Runs only at build time. */
import { publish } from "../diagrams/publish";
import type { Palette } from "./palettes";
import { variablesIn } from "./variables";

/** Any diagram does: the variables depend on the colors alone. */
const SMALLEST = "```mermaid\nflowchart LR\n  a --> b\n```";

/**
 * Returns the variables of every color Relay derives from the palette.
 * @throws {Error} When Relay refuses one of its colors or finds it hard to read, with Relay's reason.
 */
export async function publishedVariables({ id, colors }: Palette): Promise<string> {
  const { html } = await publish(SMALLEST, { id: `palette-${id}`, plain: true, colors });
  return variablesIn(html);
}
