/** Finds the same six parts and five links in both drawings. */

/** One part as Mermaid draws it: a shape with a label on it. */
export type MermaidPart = {
  whole: SVGGElement;
  shape: SVGGraphicsElement;
  label: SVGGElement;
  words: Element;
};

/** One part as Relay draws it. */
export type RelayPart = {
  whole: SVGGElement;
  /** The first of `shapes` to give the part its size. */
  outline: SVGGraphicsElement;
  /** Everything stretched with the part: outlines, faces and hatching. */
  shapes: SVGGraphicsElement[];
  /** Its flat color, when it has one. */
  plate: SVGGraphicsElement | null;
  name: SVGTextElement;
  /** Its glyph and status lines, which Mermaid doesn't draw. */
  details: SVGGraphicsElement[];
};

/** The same part in both drawings. */
export type Part = { mermaid: MermaidPart; relay: RelayPart };

/** What joins and explains the parts of Relay's drawing. */
export type RelayLinks = { lines: SVGPathElement[]; notes: SVGGraphicsElement[] };

/**
 * Finds one element.
 * @throws {Error} When nothing in `scope` matches.
 */
export function requireIn<T extends Element>(scope: ParentNode, selector: string): T {
  const found = scope.querySelector<T>(selector);
  if (!found) throw new Error(`The comparison has no ${selector}.`);
  return found;
}

function relayPart(whole: SVGGElement): RelayPart {
  const writing = requireIn<SVGGElement>(whole, ":scope > g:last-child");
  const name = requireIn<SVGTextElement>(writing, "text");
  return {
    whole,
    outline: requireIn(whole, ".face"),
    shapes: [
      ...whole.querySelectorAll<SVGGraphicsElement>(
        ":scope > :not(g), :scope > .shell > :not(.slab)",
      ),
    ],
    plate: whole.querySelector<SVGGraphicsElement>(".slab"),
    name,
    details: [...writing.querySelectorAll<SVGGraphicsElement>(":scope > *")].filter(
      (detail) => detail !== name,
    ),
  };
}

function mermaidPart(drawing: SVGSVGElement, id: string): MermaidPart {
  const whole = requireIn<SVGGElement>(drawing, `[id*="-flowchart-${id}-"]`);
  return {
    whole,
    shape: requireIn(whole, ".label-container"),
    label: requireIn(whole, ".label"),
    words: requireIn(whole, ".nodeLabel p"),
  };
}

/**
 * Pairs every part of Relay's drawing with Mermaid's, in the order of the story.
 * @throws {Error} When the drawings don't show the same parts.
 */
export function pairParts(mermaid: SVGSVGElement, relay: SVGSVGElement): Part[] {
  return [...relay.querySelectorAll<SVGGElement>("[data-node]")].map((whole) => ({
    mermaid: mermaidPart(mermaid, whole.dataset.node ?? ""),
    relay: relayPart(whole),
  }));
}

/** Finds Mermaid's links. */
export function mermaidLinks(drawing: SVGSVGElement): SVGPathElement[] {
  return [...drawing.querySelectorAll<SVGPathElement>("[data-edge]")];
}

/** Finds Relay's links, their ends and labels, and the legend. */
export function relayLinks(drawing: SVGSVGElement): RelayLinks {
  return {
    lines: [...drawing.querySelectorAll<SVGPathElement>("[data-route] path")],
    notes: [
      ...drawing.querySelectorAll<SVGGraphicsElement>(
        "[data-terminal], :scope > text, [data-legend]",
      ),
    ],
  };
}
