/** Adds a copy button to each block of code. A page without scripts has none, so none is ever dead. */
import { site } from "../../site";

/** How long a button says what happened, in milliseconds. */
const SHOWN_FOR = 2500;

function selectText(block: HTMLElement): void {
  getSelection()?.selectAllChildren(block);
}

function copyButton(code: HTMLElement): HTMLButtonElement {
  const text = code.textContent.trimEnd();
  const button = document.createElement("button");
  button.type = "button";
  button.className = "docs-copy";
  button.textContent = "Copy";
  button.setAttribute("aria-live", "polite");
  button.toggleAttribute("data-copy-install", text.split("\n").includes(site.install));

  let restoring: ReturnType<typeof setTimeout> | undefined;
  function say(message: string) {
    button.textContent = message;
    clearTimeout(restoring);
    restoring = setTimeout(() => {
      button.textContent = "Copy";
    }, SHOWN_FOR);
  }

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      say("Copied");
    } catch (error) {
      console.warn("The browser refused the clipboard.", error);
      selectText(code);
      say("Selected, copy it yourself");
    }
  });
  return button;
}

/** Puts a button in the corner of every code block that is a direct part of `article`. */
export function addCopyButtons(article: HTMLElement): void {
  for (const block of article.querySelectorAll<HTMLElement>("pre.astro-code")) {
    // The block scrolls sideways and its button doesn't, so they need a box around both.
    const box = document.createElement("div");
    box.className = "docs-code";
    block.replaceWith(box);
    box.append(block, copyButton(block));
  }
}
