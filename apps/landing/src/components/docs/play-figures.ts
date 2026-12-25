/** Makes a docs page's drawings playable. Until then, and without scripts, they are readable stills. */

/**
 * Runs `change` and scrolls by as much as it moved what the visitor is looking at. A mounted story folds its
 * steps away, so every figure above a heading that was linked to would otherwise push it out of sight.
 */
function holdPlace<Outcome>(article: HTMLElement, change: () => Outcome): Outcome {
  const held = [...article.children].find((child) => child.getBoundingClientRect().top >= 0);
  const before = held?.getBoundingClientRect().top ?? 0;
  const outcome = change();
  const moved = (held?.getBoundingClientRect().top ?? 0) - before;
  if (scrollY > 0) scrollBy({ top: moved, behavior: "instant" });
  return outcome;
}

/**
 * Loads what the figures in `article` need and mounts them. Relay's code isn't loaded for a page without
 * figures. A failure leaves the drawings as they are and is logged once.
 */
export async function playFigures(article: HTMLElement): Promise<void> {
  if (!article.querySelector("[data-relay-root], figure.relay-figure")) return;
  try {
    const { loadPlayers, mountArticle } = await import("@steamfield/relay/bootstrap");
    const loaded = await loadPlayers(article);
    // Mounting comes last: a figure whose code isn't here yet would stay a still. The others still play.
    const mounted = holdPlace(article, () => mountArticle(article));
    const problems = [loaded, mounted].flatMap((step) => (step.ok ? [] : step.diagnostics));
    if (problems.length > 0) console.error("Some diagrams on this page can't be played.", problems);
  } catch (error) {
    console.error("The diagrams on this page can't be played.", error);
  }
}
