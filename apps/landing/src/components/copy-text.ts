/** Makes a button copy the text beside it, and say in its own label how that went. */

/** How long a button says what happened, in milliseconds. */
const SHOWN_FOR = 2500;

/**
 * Copies what `source` says when `button` is pressed. Where the browser refuses the clipboard, the
 * text is selected instead, so the visitor can copy it themselves.
 *
 * @param refused What the button says when the text is selected and not copied.
 */
export function copyOnPress(
  button: HTMLButtonElement,
  source: HTMLElement,
  refused = "Selected, copy it yourself",
): void {
  const label = button.textContent;
  let restoring: ReturnType<typeof setTimeout> | undefined;

  function say(message: string) {
    button.textContent = message;
    clearTimeout(restoring);
    restoring = setTimeout(() => {
      button.textContent = label;
    }, SHOWN_FOR);
  }

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(source.textContent.trimEnd());
      say("Copied");
    } catch (error) {
      console.warn("The browser refused the clipboard.", error);
      getSelection()?.selectAllChildren(source);
      say(refused);
    }
  });
}
