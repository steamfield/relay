/** Lets a reader copy each block of code. A page without scripts has no button, so none is ever dead. */
import { connectCopy } from "../../code/connect-copy";
import { find } from "../../dom/find";
import { site } from "../../site";
import { copyOnPress, selectContents } from "../copy-text";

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

/** Connects the button over each Relay example in `article`, and puts one in the corner of other code. */
export function addCopyButtons(article: HTMLElement): void {
  for (const example of article.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    const code = find(example, "pre");
    connectCopy(example, {
      text: () => code.textContent.trimEnd(),
      select: () => selectContents(code),
    });
  }
  for (const block of article.querySelectorAll<HTMLElement>(
    ":not([data-docs-example]) > pre.astro-code",
  )) {
    // The block scrolls sideways and its button doesn't, so they need a box around both.
    const box = document.createElement("div");
    box.className = "docs-code";
    block.replaceWith(box);
    box.append(block, copyButton(block));
  }
}
