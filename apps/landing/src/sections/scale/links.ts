/**
 * Marks what one part connects to in a drawing: `data-lit` on the part and its links, and
 * `data-quiet` on everything that isn't the part, one of its links or a part at their other end.
 */
import { decodeIndex } from "@steamfield/relay/payload";

const MARKS = ["data-lit", "data-quiet"] as const;

/** The two parts a link joins. */
type Ends = readonly [from: string, to: string];

/**
 * Every link's ends, by the id of the figure it is in and then by its own id. Only flowcharts are
 * in it. Fading would hide the story of a sequence or a state diagram, and the words on a link between
 * tables or classes can't fade with it.
 */
export type LinkEnds = ReadonlyMap<string, ReadonlyMap<string, Ends>>;

/**
 * Reads which parts every link joins from the data Relay publishes with the diagram.
 * @throws {Error} When Relay can't read that data.
 */
export function readLinkEnds(index: string): LinkEnds {
  const read = decodeIndex(index);
  if (!read.ok) throw new Error("The diagram's links can't be read.", { cause: read.diagnostics });
  return new Map(
    read.value.views
      .filter(({ type }) => type === undefined)
      .map(({ figureId, edges }) => [
        figureId,
        new Map(edges.map(({ id, from, to }) => [id, [from, to]] as const)),
      ]),
  );
}

/** Takes every mark off the drawings inside `root`. */
export function clearLinks(root: Element): void {
  for (const mark of MARKS)
    for (const element of root.querySelectorAll(`[${mark}]`)) element.removeAttribute(mark);
}

/** Marks one part's links and neighbors in every layout of a view. Only a flowchart gets marks. */
export function lightLinks(figure: Element, part: string, ends: LinkEnds): void {
  clearLinks(figure);
  const links = ends.get(figure.id);
  if (!links) return;
  for (const svg of figure.querySelectorAll(".relay-map > svg")) {
    const near = new Set([part]);
    const mark = (element: Element, lit: boolean) =>
      element.setAttribute(lit ? "data-lit" : "data-quiet", "");

    for (const link of svg.querySelectorAll<SVGGElement>("[data-route], [data-terminal]")) {
      const joined = links.get(link.dataset.route ?? link.dataset.terminal ?? "");
      const connected = joined?.includes(part) ?? false;
      mark(link, connected);
      if (joined && connected) for (const end of joined) near.add(end);
    }
    for (const group of svg.querySelectorAll("[data-group]")) mark(group, false);
    for (const node of svg.querySelectorAll<SVGGElement>("[data-node]")) {
      const id = node.dataset.node ?? "";
      if (id === part) mark(node, true);
      else if (!near.has(id)) mark(node, false);
    }
  }
}
