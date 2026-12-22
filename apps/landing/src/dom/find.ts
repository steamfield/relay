/**
 * Finds an element the page can't work without.
 * @throws {Error} When the markup no longer has it.
 */
export function find<T extends Element = HTMLElement>(scope: ParentNode, selector: string): T {
  const found = scope.querySelector<T>(selector);
  if (!found) throw new Error(`Nothing on the page matches ${selector}.`);
  return found;
}
