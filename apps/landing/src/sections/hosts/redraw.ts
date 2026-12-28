/** Loads a published copy of Checkout and moves the reader to the same place in it. */
import { loadPlayers, mountExplorer } from "@steamfield/relay/explorer";
import { recolor } from "../../colors/variables";
import type { MountedDiagram } from "../../demo/mount";
import { find } from "../../dom/find";

type Drawing = { html: string; style: string };

/**
 * Waits for the drawing and its print before touching the live diagram.
 * @throws {Error} When the file or its print is missing.
 */
export async function drawing(file: string, palette: string, opening: Drawing) {
  let source = opening;
  if (file) {
    const response = await fetch(file);
    if (!response.ok) throw new Error(`Could not load ${file}.`);
    source = (await response.json())[palette];
  }
  const copy = document.createElement("template");
  copy.innerHTML = source.html;
  const root = find(copy.content, "[data-relay-root]");
  const loaded = await loadPlayers(root);
  if (!loaded.ok) throw new Error(loaded.diagnostics[0]?.message);
  return { root, style: source.style };
}

/**
 * Keeps the root that holds the measured heights at each width. Only the figures inside it change.
 * @throws {Error} When Relay refuses a published figure.
 */
export function replace(live: MountedDiagram, next: HTMLElement): void {
  const { root, explorer } = live;
  const path = explorer.current();
  const point = explorer.player()?.snapshot();
  const playing = root.querySelector(".relay-play span")?.textContent === "Pause";
  const walkthrough = root.querySelector("details")?.open;
  explorer.destroy();
  const figures = root.querySelectorAll("figure");
  next.querySelectorAll("figure").forEach((figure, index) => {
    const height = figures[index]?.style.getPropertyValue("--tallest-map");
    if (height) figure.style.setProperty("--tallest-map", height);
  });
  const previous = [...root.childNodes];
  const colors = root.getAttribute("style") ?? "";
  root.replaceChildren(...next.childNodes);
  recolor(root, next.getAttribute("style") ?? "");
  const mounted = mountExplorer(root, { path });
  if (mounted.ok) live.explorer = mounted.value;
  else {
    root.replaceChildren(...previous);
    root.style.cssText = colors;
    const restored = mountExplorer(root, { path });
    if (!restored.ok) throw new Error(restored.diagnostics[0]?.message);
    live.explorer = restored.value;
  }
  const details = root.querySelector("details");
  if (details && walkthrough !== undefined) details.open = walkthrough;
  const player = live.explorer.player();
  if (point && !point.poster) player?.seek(point.time);
  if (playing) player?.play();
  if (!mounted.ok) throw new Error(mounted.diagnostics[0]?.message);
}
