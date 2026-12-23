/** Loads the code that plays the types of diagram a page has. Flowcharts need nothing more. */
import { loadPlayers } from "relay-diagrams/explorer";

/**
 * Waits for what the diagrams in `container` need to play. If it doesn't arrive, those diagrams stay
 * drawings with their text, and everything else still works.
 *
 * @param label Names the diagram in the logged error.
 */
export async function preparePlayers(container: Element, label: string): Promise<void> {
  const loaded = await loadPlayers(container);
  if (!loaded.ok) console.error(`A sequence in ${label} can't be played.`, loaded.diagnostics);
}
