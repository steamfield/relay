/** Switches between the agent's session and the file, which is the reader's to change. */
import { find } from "../../dom/find";
import { followSwitch, showExample } from "../../dom/follow-switch";
import { offerCopy } from "../../live/offer-copy";
import { withMotion } from "../../motion/tools";
import { createWorkspace } from "./workspace";

/** Turns the file on. It has to be on show, because its drawings are measured. */
function startFile(panel: HTMLElement): void {
  const workspace = createWorkspace(panel);
  panel.querySelectorAll<HTMLButtonElement>("[data-revision]").forEach((button, index) => {
    button.disabled = false;
    button.addEventListener("click", () => workspace.choose(index));
  });
  const copy = find<HTMLButtonElement>(panel, "[data-copy]");
  offerCopy(copy, find(panel, "[data-copy-status]"), workspace.editor);
  copy.classList.remove("invisible");
  workspace.editor.allowTyping(true);
  withMotion("the writing section", (tools) => {
    workspace.moveWith(tools);
    return () => workspace.moveWith(undefined);
  });
}

/**
 * Starts the section. The agent plays by itself, and stops while the file is on show.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startWrite(): void {
  const section = find(document, "[data-write]");
  const file = find(section, "[data-write-file]");
  let started = false;
  followSwitch(section, "write-by", (value) => {
    showExample(section, value);
    if (value !== "file" || started) return;
    started = true;
    startFile(file);
  });
}
