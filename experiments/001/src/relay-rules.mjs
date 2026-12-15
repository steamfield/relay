// Engine-agnostic Relay corrections applied after layout.
import { TOKENS as T } from "./measure.mjs";

// headingSlot: slide each group heading along the top edge to the first gap no
// route crosses. Leaves geometry untouched; only the heading box moves.
export function headingSlot(geo) {
  const groups = {};
  for (const [id, grp] of Object.entries(geo.groups)) {
    const top = grp.y, hits = [];
    for (const e of geo.edges) for (let i = 1; i < e.points.length; i++) {
      const a = e.points[i - 1], b = e.points[i];
      if ((a.y - top) * (b.y - top) <= 0 && a.y !== b.y) {
        const x = a.x + ((top - a.y) / (b.y - a.y)) * (b.x - a.x);
        hits.push(x);
      } else if (Math.abs(a.y - top) < 4 && Math.abs(b.y - top) < 4) hits.push(a.x, b.x);
    }
    const w = grp.heading.width, clear = T.lane;
    const free = (x) => hits.every((h) => h < x - clear || h > x + w + clear);
    let x = grp.x + T.groupInset;
    const limit = grp.x + grp.width - T.groupInset - w;
    while (x <= limit && !free(x)) x += 4;
    groups[id] = { ...grp, heading: { ...grp.heading, x: x <= limit ? x : grp.heading.x } };
  }
  return { ...geo, groups };
}
