/** The button that copies the file, and the words beside it that say whether it worked. */

/** How long the confirmation stays, in milliseconds. */
const SHOWN_FOR = 2500;

/** Copies whatever `text` returns at the time of the press, or selects it when copying is blocked. */
export function offerCopy(
  button: HTMLButtonElement,
  status: HTMLElement,
  { text, select }: { text: () => string; select: () => void },
): void {
  let hiding: ReturnType<typeof setTimeout> | undefined;

  function say(message: string) {
    status.textContent = message;
    clearTimeout(hiding);
    hiding = setTimeout(() => {
      status.textContent = "";
    }, SHOWN_FOR);
  }

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text());
      say("Copied");
    } catch (error) {
      console.warn("The browser refused the clipboard.", error);
      select();
      say("Copying is blocked here. The file is selected, so you can copy it yourself.");
    }
  });
}
