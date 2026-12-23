/** Loads the code that plays the diagrams on a page. Only sequences and state stories need any. */
import { loadPlayers } from "relay-diagrams/explorer";

/**
 * Waits for what the diagrams in `container` need to play. If it doesn't arrive, those diagrams stay
 * drawings with their text, and everything else still works.
 *
 * @param label Names the diagram in the logged error.
 */
export async function preparePlayers(container: Element, label: string): Promise<void> {
  const loaded = await loadPlayers(container);
  if (loaded.ok) return;
  // Relay's sentence names each type that failed.
  const reason = loaded.diagnostics.map(({ message }) => message).join(" ");
  console.error(`Part of ${label} can't be played. ${reason}`, loaded.diagnostics);
}
