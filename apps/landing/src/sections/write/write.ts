/** Plays the agent's three edits once, then hands the file and its drawing to the reader. */
import { createDemo, type Demo } from "../../demo/run";
import { find } from "../../dom/find";
import { offerCopy } from "../../live/offer-copy";
import { withMotion } from "../../motion/tools";
import { openEmpty, playSession } from "./session";
import { createWorkspace, type Workspace } from "./workspace";

/** Passes the file between the agent and the reader. The reader has it first. */
function takeTurnsWith(workspace: Workspace) {
  let readersFile = true;
  return {
    agent() {
      readersFile = false;
      workspace.editor.allowTyping(false);
      workspace.tidy();
      openEmpty(workspace);
    },
    /** An edit the reader interrupts is finished for them, so the file they get always draws. */
    reader() {
      if (readersFile) return;
      readersFile = true;
      workspace.editor.allowTyping(true);
      workspace.complete();
    },
  };
}

/** Turns on the buttons that work with or without motion. */
function enableButtons(section: HTMLElement, workspace: Workspace, demo: Demo): void {
  section.querySelectorAll<HTMLButtonElement>("[data-revision]").forEach((button, index) => {
    button.disabled = false;
    button.addEventListener("click", () => {
      demo.stop();
      workspace.choose(index);
    });
  });
  const copy = find<HTMLButtonElement>(section, "[data-copy]");
  offerCopy(copy, find(section, "[data-copy-status]"), workspace.editor);
  copy.classList.remove("invisible");
  workspace.editor.allowTyping(true);
}

/** Lets the session play while motion is allowed. */
function animate(
  section: HTMLElement,
  workspace: Workspace,
  demo: Demo,
  openForAgent: () => void,
): void {
  const stage = find(section, "[data-write-stage]");
  const replay = find(section, "[data-write-replay]");
  replay.addEventListener("click", demo.replay);
  const show = () => {
    stage.dataset.pressed = "";
  };
  withMotion(
    "the writing section",
    (tools) => {
      workspace.moveWith(tools);
      if (demo.status() === "waiting") openForAgent();
      show();
      const disable = demo.enable(tools);
      replay.classList.remove("invisible");
      return () => {
        replay.classList.add("invisible");
        workspace.moveWith(undefined);
        disable();
      };
    },
    show,
  );
}

/**
 * Starts the section. Without motion it stays on the finished file, ready to edit.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startWrite(): void {
  const section = find(document, "[data-write]");
  const workspace = createWorkspace(section);
  const giveTo = takeTurnsWith(workspace);
  const demo = createDemo({
    label: "writing",
    host: find(section, "[data-write-demo]"),
    // Beside the file on a wide screen and under it on a narrow one, where both have to show.
    watch: find(section, "[data-write-stage]"),
    script(actions, tools) {
      giveTo.agent();
      return playSession(actions, tools, workspace);
    },
    finish: workspace.finish,
    onStatus(status) {
      if (status === "done") giveTo.reader();
    },
  });
  enableButtons(section, workspace, demo);
  animate(section, workspace, demo, giveTo.agent);
}
