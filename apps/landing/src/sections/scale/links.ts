/**
 * Marks what one part connects to in a drawing: `data-lit` on the part and its links, and
 * `data-quiet` on everything that isn't the part, one of its links or a part at their other end.
 */

const MARKS = ["data-lit", "data-quiet"] as const;

/** Points measured along a link when looking for the one a label sits on. */
const SAMPLES = 60;

const partsOf = (route: string) => route.split(">");

function distanceTo(path: SVGPathElement, x: number, y: number): number {
  const length = path.getTotalLength();
  let nearest = Infinity;
  for (let step = 0; step <= SAMPLES; step++) {
    const point = path.getPointAtLength((length * step) / SAMPLES);
    nearest = Math.min(nearest, Math.hypot(point.x - x, point.y - y));
  }
  return nearest;
}

/** The link a label belongs to. Relay draws the label on its link but doesn't name the link. */
function routeOf(label: SVGTextElement, svg: Element): string {
  const x = Number(label.getAttribute("x"));
  const y = Number(label.getAttribute("y"));
  let nearest = { route: "", distance: Infinity };
  for (const link of svg.querySelectorAll<SVGGElement>("[data-route]")) {
    const path = link.querySelector("path");
    const distance = path ? distanceTo(path, x, y) : Infinity;
    if (distance < nearest.distance) nearest = { route: link.dataset.route ?? "", distance };
  }
  return nearest.route;
}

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
    for (const label of svg.querySelectorAll<SVGTextElement>(":scope > text"))
      mark(label, partsOf(routeOf(label, svg)).includes(part));
    for (const group of svg.querySelectorAll("[data-group]")) mark(group, false);
    for (const node of svg.querySelectorAll<SVGGElement>("[data-node]")) {
      const id = node.dataset.node ?? "";
      if (id === part) mark(node, true);
      else if (!near.has(id)) mark(node, false);
    }
  }
}
