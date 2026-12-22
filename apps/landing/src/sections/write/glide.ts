/**
 * Moves one drawing into the next. A part in both glides from its old place and grows to its new size,
 * a new part or color is printed, and links that changed are drawn again once the parts have landed.
 */
import { pressPart } from "../../motion/press";
import type { MotionTools } from "../../motion/tools";

type Part = {
  face: DOMRect;
  /** The outline's own attributes, for an outline that keeps its shape and changes size. */
  outline: { tag: string; size: Record<string, string> };
  /** Where each name, status and icon was, measured from the part's corner. */
  marks: Map<string, { x: number; y: number }>;
  colored: boolean;
};

/** Where everything in a drawing was on screen. */
export type Placement = { parts: Map<string, Part>; links: Set<string>; legend: string };

const GLIDE = { duration: 0.8, ease: "power3.inOut" };

/** When the parts are close enough to their places for the rest to follow, in seconds. */
const LANDING = 0.55;

const nameOf = (mark: SVGElement) => mark.textContent || (mark.getAttribute("d") ?? "");
const faceOf = (part: SVGGElement) => part.querySelector<SVGGraphicsElement>(".face");
const legendOf = (svg: SVGSVGElement) => svg.querySelector<SVGGElement>("[data-legend]");

function sizeOf(outline: Element): Record<string, string> {
  const names = outline.tagName === "path" ? ["d"] : ["width", "height"];
  return Object.fromEntries(names.map((name) => [name, outline.getAttribute(name) ?? ""]));
}

/** The shapes a part's outline is made of: its face, its color plate and its line. */
function outlinesOf(part: SVGGElement, face: Element): SVGElement[] {
  const size = JSON.stringify(sizeOf(face));
  return [...part.querySelectorAll<SVGElement>(face.tagName)].filter(
    (shape) => JSON.stringify(sizeOf(shape)) === size,
  );
}

function marksOf(part: SVGGElement, outlines: readonly SVGElement[]): SVGElement[] {
  return [...part.querySelectorAll<SVGElement>("text, path")].filter(
    (mark) => !outlines.includes(mark),
  );
}

function measurePart(part: SVGGElement, face: SVGGraphicsElement): Part {
  const box = face.getBoundingClientRect();
  const marks = marksOf(part, outlinesOf(part, face)).map((mark) => {
    const { left, top } = mark.getBoundingClientRect();
    return [nameOf(mark), { x: left - box.left, y: top - box.top }] as const;
  });
  return {
    face: box,
    outline: { tag: face.tagName, size: sizeOf(face) },
    marks: new Map(marks),
    colored: part.querySelector(".slab") !== null,
  };
}

/** A link's line and where its sheet lies, so a link counts as changed when the sheet moved. */
function lineOf(path: SVGPathElement): string {
  return `${Math.round(path.getScreenCTM()?.e ?? 0)} ${path.getAttribute("d")}`;
}

const linksOf = (svg: SVGSVGElement) => svg.querySelectorAll<SVGPathElement>("[data-route] path");

/** Reads a drawing's places before it is taken away. A drawing still moving is read as it stands. */
export function placementOf(svg: SVGSVGElement): Placement {
  const parts = new Map<string, Part>();
  for (const part of svg.querySelectorAll<SVGGElement>("[data-node]")) {
    const face = faceOf(part);
    if (face) parts.set(part.dataset.node ?? "", measurePart(part, face));
  }
  const links = new Set([...linksOf(svg)].map(lineOf));
  return { parts, links, legend: legendOf(svg)?.textContent ?? "" };
}

/** The place `x` and `y` away from where the drawing puts an element. */
function shifted({ gsap }: MotionTools, element: SVGElement, x: number, y: number) {
  return {
    x: Number(gsap.getProperty(element, "x")) + x,
    y: Number(gsap.getProperty(element, "y")) + y,
  };
}

function glidePart(tools: MotionTools, part: SVGGElement, before: Part): gsap.core.Timeline {
  const { gsap } = tools;
  const timeline = gsap.timeline();
  const face = faceOf(part);
  if (!face) return timeline;
  const now = measurePart(part, face);
  const outlines = outlinesOf(part, face);
  const marks = marksOf(part, outlines);
  const { left, top } = before.face;
  timeline.from(
    part,
    { ...GLIDE, ...shifted(tools, part, left - now.face.left, top - now.face.top) },
    0,
  );
  if (before.outline.tag === now.outline.tag)
    timeline.from(outlines, { ...GLIDE, attr: before.outline.size }, 0);
  for (const mark of marks) {
    const from = before.marks.get(nameOf(mark));
    const to = now.marks.get(nameOf(mark));
    if (!from || !to) timeline.from(mark, { opacity: 0, duration: 0.3 }, LANDING);
    else
      timeline.from(mark, { ...GLIDE, ...shifted(tools, mark, from.x - to.x, from.y - to.y) }, 0);
  }
  const plates = part.querySelectorAll(".slab");
  if (plates.length > 0 && !before.colored) {
    timeline.from(plates, { opacity: 0, duration: 0.12 }, LANDING);
    timeline.from(plates, { x: 0, y: 0, duration: 0.6, ease: "back.out(2.4)" }, LANDING);
  }
  return timeline;
}

/** Draws again the links that changed, with their arrowheads. */
function redrawLinks({ gsap }: MotionTools, before: Placement, svg: SVGSVGElement) {
  const timeline = gsap.timeline();
  const changed = [...linksOf(svg)].filter((link) => !before.links.has(lineOf(link)));
  for (const link of changed) {
    // A dashed link's pattern is its dash array, which drawing would overwrite.
    if (link.hasAttribute("stroke-dasharray"))
      timeline.from(link, { opacity: 0, duration: 0.35 }, 0);
    else timeline.from(link, { drawSVG: "0% 0%", duration: 0.45, ease: "power2.inOut" }, 0);
  }
  const keys = changed.map((link) => link.closest<SVGElement>("[data-route]")?.dataset.route);
  const ends = [...svg.querySelectorAll<SVGGElement>("[data-terminal]")].filter((end) =>
    keys.includes(end.dataset.terminal),
  );
  if (ends.length > 0) timeline.from(ends, { opacity: 0, duration: 0.25 }, 0.35);
  return timeline;
}

/** Builds the movement from `before` to the drawing now on screen, paused at its first frame. */
export function glide(
  tools: MotionTools,
  before: Placement,
  svg: SVGSVGElement,
): gsap.core.Timeline {
  const timeline = tools.gsap.timeline({ paused: true });
  timeline.add(redrawLinks(tools, before, svg), LANDING);
  for (const part of svg.querySelectorAll<SVGGElement>("[data-node]")) {
    const old = before.parts.get(part.dataset.node ?? "");
    timeline.add(old ? glidePart(tools, part, old) : pressPart(tools, part, LANDING), 0);
  }
  // Messages on their way belong to links that aren't drawn yet.
  const messages = svg.querySelectorAll(":scope > text, :scope > circle");
  if (messages.length > 0) timeline.from(messages, { opacity: 0, duration: 0.25 }, LANDING + 0.35);
  const legend = legendOf(svg);
  if (legend && legend.textContent !== before.legend)
    timeline.from(legend, { opacity: 0, duration: 0.35 }, LANDING + 0.2);
  return timeline;
}
