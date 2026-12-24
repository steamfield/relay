/** Adds a copy button to each block of code. A page without scripts has none, so none is ever dead. */
import { site } from "../../site";
import { copyOnPress } from "../copy-text";

function copyButton(code: HTMLElement): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "docs-copy";
  button.textContent = "Copy";
  button.setAttribute("aria-live", "polite");
  button.toggleAttribute("data-copy-install", code.textContent.split("\n").includes(site.install));
  copyOnPress(button, code);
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
