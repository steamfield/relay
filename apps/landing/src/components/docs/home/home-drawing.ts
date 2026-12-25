/** Makes the drawing on the docs home playable. */

/**
 * Loads Relay's player and mounts the diagram inside `host`. When the code doesn't arrive, the reason is
 * logged once and the drawing stays a still with its steps in words.
 */
export async function startHomeDrawing(host: HTMLElement): Promise<void> {
  try {
    const { mountDiagram } = await import("../../../demo/mount");
    await mountDiagram(host, "the docs home");
  } catch (error) {
    host.dataset.static = "";
    console.error("The diagram on the docs home can't be played.", error);
  }
}
