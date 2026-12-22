/** Finds the section's own elements. */

/**
 * The first match inside `scope`.
 * @throws {Error} When the markup no longer has it.
 */
export function find<T extends Element = HTMLElement>(scope: ParentNode, selector: string): T {
  const found = scope.querySelector<T>(selector);
  if (!found) throw new Error(`The writing section has no ${selector}.`);
  return found;
}
