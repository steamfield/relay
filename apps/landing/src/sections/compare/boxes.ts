/** Where things are on screen, and how to stand one drawing's shapes where the other's are. */

/** A rectangle in screen pixels. */
export type Box = { x: number; y: number; width: number; height: number };

/** Carries any box along with the move that takes one box to another. */
export type Placement = (box: Box) => Box;

/** GSAP's values for a shape standing in a given box. */
export type Pose = { x: number; y: number; scaleX: number; scaleY: number };

/** Screen pixels to one unit of the drawing the shape is in. */
export function scaleOf(shape: SVGGraphicsElement): number {
  const matrix = shape.getScreenCTM();
  if (!matrix) throw new Error("A drawing that isn't laid out can't be measured.");
  return matrix.a;
}

/** The shape's outline without its stroke. The browser's own client box may count the stroke. */
export function boxOf(shape: SVGGraphicsElement): Box {
  const { x, y, width, height } = shape.getBBox();
  const corner = new DOMPoint(x, y).matrixTransform(shape.getScreenCTM() ?? undefined);
  const scale = scaleOf(shape);
  return { x: corner.x, y: corner.y, width: width * scale, height: height * scale };
}

/** The words inside an HTML label, without the room around them. */
export function wordsIn(label: Element): Box {
  const range = document.createRange();
  range.selectNodeContents(label);
  const { x, y, width, height } = range.getBoundingClientRect();
  return { x, y, width, height };
}

/** Stretches `from` over `to`, so their edges meet. */
export function stretch(from: Box, to: Box): Placement {
  const across = to.width / from.width;
  const down = to.height / from.height;
  return (box) => ({
    x: to.x + (box.x - from.x) * across,
    y: to.y + (box.y - from.y) * down,
    width: box.width * across,
    height: box.height * down,
  });
}

/** Resizes `from` to the width of `to` and centers it there, keeping its proportions. */
export function center(from: Box, to: Box): Placement {
  const height = from.height * (to.width / from.width);
  return stretch(from, { ...to, y: to.y + (to.height - height) / 2, height });
}

/** The pose that stands `shape` in `box`, for a shape that rests at `rest` and isn't resized. */
export function poseIn(box: Box, shape: SVGGraphicsElement, rest: Pose): Pose {
  const now = boxOf(shape);
  const scale = scaleOf(shape);
  return {
    x: rest.x + (box.x - now.x) / scale,
    y: rest.y + (box.y - now.y) / scale,
    scaleX: box.width / now.width,
    scaleY: box.height / now.height,
  };
}
