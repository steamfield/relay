/**
 * Marks what one part connects to in a drawing: `data-lit` on the part and its links, and
 * `data-quiet` on everything that isn't the part, one of its links or a part at their other end.
 */

const MARKS = ["data-lit", "data-quiet"] as const;

const partsOf = (route: string) => route.split(">");

/** Takes every mark off the drawings inside `root`. */
export function clearLinks(root: Element): void {
  for (const mark of MARKS)
    for (const element of root.querySelectorAll(`[${mark}]`)) element.removeAttribute(mark);
}

/** Marks one part's links and neighbors in every layout of a view. */
export function lightLinks(figure: Element, part: string): void {
  clearLinks(figure);
  for (const svg of figure.querySelectorAll(".relay-map > svg")) {
    const near = new Set([part]);
    const mark = (element: Element, lit: boolean) =>
      element.setAttribute(lit ? "data-lit" : "data-quiet", "");

    for (const link of svg.querySelectorAll<SVGGElement>("[data-route], [data-terminal]")) {
      const ends = partsOf(link.dataset.route ?? link.dataset.terminal ?? "");
      const connected = ends.includes(part);
      mark(link, connected);
      if (connected) for (const end of ends) near.add(end);
    }
    for (const group of svg.querySelectorAll("[data-group]")) mark(group, false);
    for (const node of svg.querySelectorAll<SVGGElement>("[data-node]")) {
      const id = node.dataset.node ?? "";
      if (id === part) mark(node, true);
      else if (!near.has(id)) mark(node, false);
    }
  }
}
