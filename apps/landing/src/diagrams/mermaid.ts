/** Mermaid's own drawing of the checkout example, unaltered. `npm run mermaid` saves it. */
import dark from "./checkout.mermaid.dark.svg?raw";
import light from "./checkout.mermaid.svg?raw";

const drawings = { light, dark };

/** The id Mermaid gave its drawing. Every other id and every style rule in the file starts with it. */
const MERMAID_ID = "mermaid-checkout";

/**
 * Returns the drawing with its ids renamed, so a page can hold it more than once.
 *
 * @param id Unique on the page.
 */
export function mermaidDrawing(id: string, theme: keyof typeof drawings = "light"): string {
  return drawings[theme].replaceAll(MERMAID_ID, id);
}
