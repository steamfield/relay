/**
 * Loads the code some diagrams on a page need. Sequences and state stories need it to play, and a Gantt
 * chart to draw today's line and to take a reader from a task to what it changes and back.
 */
import { loadPlayers } from "@steamfield/relay/explorer";

/**
 * Waits for what the diagrams in `container` need. If it doesn't arrive, those diagrams stay
 * drawings with their text and ordinary links, and everything else still works.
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
