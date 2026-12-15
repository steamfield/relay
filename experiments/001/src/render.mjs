// Evidence renderer: SVG + PNG of normalized geometry. Not a Switchboard renderer.
// Red rings mark scored defects so the images and the scorecard agree.
import { Resvg } from "@resvg/resvg-js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function toSvg(g, geo, scored, title) {
  const M = 24, W = Math.ceil(geo.width + 2 * M), H = Math.ceil(geo.height + 2 * M + 28);
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${-M} ${-M - 28} ${W} ${H}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif">`);
  o.push(`<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#B9C2BD" stroke-width="1.5"/></pattern>`);
  o.push(`<marker id="arr" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#1F2A26"/></marker></defs>`);
  o.push(`<rect x="${-M}" y="${-M - 28}" width="${W}" height="${H}" fill="#FFFFFF"/>`);
  o.push(`<text x="0" y="-22" font-size="13" fill="#46524D">${esc(title)}</text>`);
  for (const grp of Object.values(geo.groups)) {
    o.push(`<rect x="${grp.x}" y="${grp.y}" width="${grp.width}" height="${grp.height}" fill="none" stroke="#9AA59F" stroke-width="1"/>`);
    const h = grp.heading;
    o.push(`<rect x="${h.x}" y="${h.y}" width="${h.width}" height="${h.height}" fill="#FFFFFF"/>`);
    o.push(`<text x="${h.x + 4}" y="${h.y + 15}" font-size="14" font-weight="500" fill="#1F2A26">${esc(grp.label)}</text>`);
  }
  for (const n of g.nodes.values()) {
    const r = geo.nodes[n.id];
    const dark = n.kind === "gateway";
    const fill = dark ? "#151A18" : n.kind === "external" ? "url(#hatch)" : "#FFFFFF";
    if (n.shape === "store") {
      o.push(`<path d="M${r.x},${r.y + 6} v${r.height - 12} a${r.width / 2},6 0 0 0 ${r.width},0 v${-(r.height - 12)}" fill="#FFF" stroke="#1F2A26" stroke-width="1.5"/>`);
      o.push(`<ellipse cx="${r.x + r.width / 2}" cy="${r.y + 6}" rx="${r.width / 2}" ry="6" fill="#D5DBD7" stroke="#1F2A26" stroke-width="1.5"/>`);
    } else if (n.shape === "decision") {
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      o.push(`<path d="M${cx},${r.y} L${r.x + r.width},${cy} L${cx},${r.y + r.height} L${r.x},${cy} z" fill="#FFF" stroke="#1F2A26" stroke-width="1.5"/>`);
    } else {
      o.push(`<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="2" fill="${fill}" stroke="#1F2A26" stroke-width="1.5"/>`);
    }
    const ink = dark ? "#FFFFFF" : "#1F2A26", sub = dark ? "#C9D1CD" : "#5B6762";
    const ty = r.y + (n.shape === "store" ? 16 : 12);
    o.push(`<text x="${r.x + 12}" y="${ty + 15}" font-size="15" font-weight="600" fill="${ink}">${esc(n.label)}</text>`);
    if (n.subtitle) o.push(`<text x="${r.x + 12}" y="${ty + 33}" font-size="13" fill="${sub}">${esc(n.subtitle)}</text>`);
  }
  for (const e of geo.edges) {
    if (e.points.length < 2) continue;
    const d = e.points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const w = e.style === "thick" ? 3 : 1.25, dash = e.style === "dotted" ? ` stroke-dasharray="3 3"` : "";
    o.push(`<path d="${d}" fill="none" stroke="#1F2A26" stroke-width="${w}"${dash} marker-end="url(#arr)"/>`);
    o.push(`<circle cx="${e.points[0].x}" cy="${e.points[0].y}" r="2" fill="#1F2A26"/>`);
    if (e.labelBox) {
      const b = e.labelBox;
      o.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="#FFFFFF" opacity="0.92"/>`);
      o.push(`<text x="${b.x + 4}" y="${b.y + 13}" font-size="13" font-weight="500" fill="#1F2A26">${esc(e.label)}</text>`);
    }
  }
  // Defect markers.
  const mark = (p, c) => o.push(`<circle cx="${p.x}" cy="${p.y}" r="7" fill="none" stroke="${c}" stroke-width="2"/>`);
  const edge = new Map(geo.edges.map((e) => [e.id, e]));
  const mid = (e) => { const p = e.points, i = Math.floor((p.length - 1) / 2); return { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 }; };
  for (const is of scored.issues) {
    if (is.type === "crossing" || is.type === "overlap") mark(is.at, "#D0342C");
    else if (is.type === "route-through-node") { const r = geo.nodes[is.node]; mark({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, "#D0342C"); }
    else if (is.type === "route-through-heading" || is.type === "rides-group-border") mark(mid(edge.get(is.edge)), "#E08A00");
  }
  o.push(`</svg>`);
  return o.join("\n");
}

export function toPng(svg) {
  return new Resvg(svg, { fitTo: { mode: "zoom", value: 1.5 }, font: { loadSystemFonts: true, defaultFontFamily: "Helvetica Neue" } }).render().asPng();
}
