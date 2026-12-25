/** Shows what a few of the kinds do when their file changes, then hands all of them to the reader. */
import { createTabs } from "@steamfield/ui/tabs";
import { createPointer, type Pointer } from "../../demo/pointer";
import { createDemo } from "../../demo/run";
import { find } from "../../dom/find";
import { createMarker } from "../../motion/marker";
import { withMotion } from "../../motion/tools";
import { createBoard } from "./board";
import { type Kind, kinds } from "./kinds";
import { playSession } from "./session";

const shown = kinds.filter(({ edit }) => edit);

/**
 * Starts the section. Without motion it stays on the first kind, ready to edit.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startKinds(): void {
  const section = find(document, "[data-kinds]");
  const host = find(section, "[data-kinds-demo]");
  const stage = find(section, "[data-kinds-stage]");
  const replay = find(section, "[data-kinds-replay]");
  const marker = createMarker(find(section, "[data-marker]"));
  const [first] = kinds;
  const last = shown.at(-1);
  if (!first || !last) throw new Error("The section has no kinds of diagram to show.");
  const board = createBoard(section, first, marker);
  let pointer: Pointer | undefined;
  /** The edit being typed for the reader. */
  let unfinished: Kind | undefined;
  let entrance: gsap.core.Timeline | undefined;
  let byPointer = false;

  createTabs(section, {
    onValueChange(id) {
      const kind = kinds.find((one) => one.id === id);
      if (!kind) return;
      // The demo plays its own entrances. An edit the reader leaves behind needs no finishing.
      unfinished = undefined;
      entrance = board.open(kind);
      if (!byPointer) entrance?.play();
    },
  });

  function pick(kind: Kind) {
    entrance = undefined;
    byPointer = true;
    const tab = board.tabOf(kind);
    if (tab.getAttribute("aria-selected") === "true") entrance = board.open(kind);
    else tab.click();
    byPointer = false;
    return entrance;
  }

  const demo = createDemo({
    label: "kinds",
    host,
    // On a phone the drawing is under the file, and both have to show.
    watch: find(section, "[data-kinds-panel]"),
    script(actions, tools) {
      board.editor.allowTyping(false);
      pointer ??= createPointer(tools, host);
      return playSession(actions, tools, shown, {
        board,
        pointer,
        pick,
        onEdit: (kind) => {
          unfinished = kind;
        },
      });
    },
    finish() {
      pick(last)?.progress(1);
      board.edit(last)?.progress(1);
    },
    onStatus(status) {
      if (status !== "done") return;
      pointer?.hide();
      board.editor.allowTyping(true);
      if (unfinished) board.edit(unfinished)?.play();
      unfinished = undefined;
    },
  });
  replay.addEventListener("click", demo.replay);
  board.editor.allowTyping(true);

  const show = () => {
    stage.dataset.pressed = "";
  };
  withMotion(
    "the kinds of diagram",
    (tools) => {
      const settle = marker.enliven(tools);
      board.moveWith(tools);
      show();
      const disable = demo.enable(tools);
      replay.classList.remove("invisible");
      return () => {
        replay.classList.add("invisible");
        board.moveWith(undefined);
        disable();
        settle();
      };
    },
    show,
  );
}
