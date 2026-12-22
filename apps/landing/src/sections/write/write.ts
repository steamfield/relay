/** Plays the agent's three edits once, then hands the file and its drawing to the reader. */
import { createDemo, type Demo } from "../../demo/run";
import { find } from "../../dom/find";
import { withMotion } from "../../motion/tools";
import { offerCopy } from "./copy";
import { createDesk, type Desk } from "./desk";
import { openEmpty, playSession } from "./session";

/** Passes the file between the agent and the reader. The reader has it first. */
function takeTurnsWith(desk: Desk) {
  let readersFile = true;
  return {
    agent() {
      readersFile = false;
      desk.editor.allowTyping(false);
      desk.tidy();
      openEmpty(desk);
    },
    /** An edit the reader interrupts is finished for them, so the file they get always draws. */
    reader() {
      if (readersFile) return;
      readersFile = true;
      desk.editor.allowTyping(true);
      desk.complete();
    },
  };
}

/** Turns on the buttons that work with or without motion. */
function enableButtons(section: HTMLElement, desk: Desk, demo: Demo): void {
  section.querySelectorAll<HTMLButtonElement>("[data-revision]").forEach((button, index) => {
    button.disabled = false;
    button.addEventListener("click", () => {
      demo.stop();
      desk.choose(index);
    });
  });
  const copy = find<HTMLButtonElement>(section, "[data-copy]");
  offerCopy(copy, find(section, "[data-copy-status]"), desk.editor);
  copy.classList.remove("invisible");
  desk.editor.allowTyping(true);
}

/** Lets the session play while motion is allowed. */
function animate(section: HTMLElement, desk: Desk, demo: Demo, openForAgent: () => void): void {
  const stage = find(section, "[data-write-stage]");
  const replay = find(section, "[data-write-replay]");
  replay.addEventListener("click", demo.replay);
  const show = () => {
    stage.dataset.pressed = "";
  };
  withMotion(
    "the writing section",
    (tools) => {
      desk.moveWith(tools);
      if (demo.status() === "waiting") openForAgent();
      show();
      const disable = demo.enable(tools);
      replay.classList.remove("invisible");
      return () => {
        replay.classList.add("invisible");
        desk.moveWith(undefined);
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
  const desk = createDesk(section);
  const giveTo = takeTurnsWith(desk);
  const demo = createDemo({
    label: "writing",
    host: find(section, "[data-write-demo]"),
    // Beside the file on a wide screen and under it on a narrow one, where both have to show.
    watch: find(section, "[data-write-stage]"),
    script(actions, tools) {
      giveTo.agent();
      return playSession(actions, tools, desk);
    },
    finish: desk.finish,
    onStatus(status) {
      if (status === "done") giveTo.reader();
    },
  });
  enableButtons(section, desk, demo);
  animate(section, desk, demo, giveTo.agent);
}
