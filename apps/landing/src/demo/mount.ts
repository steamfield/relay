/** Turns a published diagram on, and holds the room its tallest view needs. */
import { type Explorer, mountExplorer } from "relay-diagrams/explorer";
import type { StepTimes } from "../diagrams/times";
import { find } from "../dom/find";
import { reserveViews } from "./reserve";

export type MountedDiagram = { root: HTMLElement; explorer: Explorer; times: StepTimes };

/**
 * Mounts the diagram inside `host`. When Relay refuses the figure, the static drawing stays and
 * this returns null.
 *
 * @param label Names the section in the logged error.
 * @throws {Error} When `host` has no published diagram in it.
 */
export function mountDiagram(host: HTMLElement, label: string): MountedDiagram | null {
  const root = find(host, "[data-relay-root]");
  const times: StepTimes = JSON.parse(host.dataset.times ?? "{}");
  const unused = root.cloneNode(true);
  const mounted = mountExplorer(root);
  if (!mounted.ok) {
    host.dataset.static = "";
    console.error(`The diagram in ${label} stayed static.`, mounted.diagnostics);
    return null;
  }
  reserveViews(host, { root, unused, times });
  return { root, explorer: mounted.value, times };
}
