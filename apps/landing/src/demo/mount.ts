/** Turns a published diagram on, and settles how much room its views get. */
import { type Explorer, mountExplorer } from "@steamfield/relay/explorer";
import type { StepTimes } from "../diagrams/times";
import { find } from "../dom/find";
import { easeHeight } from "./ease-height";
import { preparePlayers } from "./players";
import { reserveStories, reserveViews } from "./reserve";

export type MountedDiagram = { root: HTMLElement; explorer: Explorer; times: StepTimes };

/**
 * Mounts the diagram inside `host`, once the code its stories need is here. When Relay refuses the
 * figure, the static drawing stays and this returns null. Every view gets the tallest one's room,
 * unless the diagram has `ownHeights`.
 *
 * @param label Names the section in the logged error.
 * @throws {Error} When `host` has no published diagram in it.
 */
export async function mountDiagram(
  host: HTMLElement,
  label: string,
): Promise<MountedDiagram | null> {
  const root = find(host, "[data-relay-root]");
  const times: StepTimes = JSON.parse(host.dataset.times ?? "{}");
  await preparePlayers(root, label);
  const unused = root.cloneNode(true);
  const mounted = mountExplorer(root);
  if (!mounted.ok) {
    host.dataset.static = "";
    console.error(`The diagram in ${label} stayed static.`, mounted.diagnostics);
    return null;
  }
  if (host.dataset.ownHeights === undefined) reserveViews(host, { root, unused, times });
  else {
    reserveStories(host, { root, unused, times });
    easeHeight(host, label);
  }
  return { root, explorer: mounted.value, times };
}
