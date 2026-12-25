/** The document the page was built with, until the live one takes its place. */

/** Lays the live document out at its real width, out of sight. */
const OUT_OF_SIGHT = ["invisible", "absolute", "inset-x-0", "top-0"];

/** The published document, and when it may be replaced. */
export type PublishedDocument = {
  /** Resolves once the page's own player has taken over the drawing. */
  playerStarts: () => Promise<void>;
  /** Whether the visitor has pressed something in it, so that replacing it would lose their place. */
  inUse: () => boolean;
  /** Puts the live document where this one was. Later calls do nothing. */
  giveWay: () => void;
};

/**
 * Watches over the published document.
 *
 * @param live The live document's container, which starts out of sight over the published one.
 */
export function publishedDocument(still: HTMLElement, live: HTMLElement): PublishedDocument {
  let used = false;
  for (const type of ["pointerdown", "focusin"])
    still.addEventListener(type, () => {
      used = true;
    });
  return {
    // The docs page mounts every figure it finds in one go, and gives up on all of them if one is already
    // mounted. The reader brings the same code, so once that is here the page's own turn always comes.
    playerStarts: () =>
      new Promise((resolve) => {
        const isPlayable = () => still.querySelector("[data-relay-active], .relay-stage") !== null;
        if (isPlayable()) return resolve();
        const observer = new MutationObserver(() => {
          if (!isPlayable()) return;
          observer.disconnect();
          resolve();
        });
        observer.observe(still, { subtree: true, childList: true, attributes: true });
      }),
    inUse: () => used && still.isConnected,
    giveWay() {
      still.remove();
      live.classList.remove(...OUT_OF_SIGHT);
    },
  };
}
