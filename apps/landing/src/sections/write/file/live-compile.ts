/** Redraws the diagram from what the reader types, and says what is wrong when it can't be drawn. */
import { preparePlayers } from "../../../demo/players";
import type { Compiled } from "./compile";
import type { Editor } from "./editor";
import type { ProblemNote } from "./problem-note";

/** How long the reader must pause before the file is drawn again, in milliseconds. */
const PAUSE = 400;

/** How long a drawing may take before the note says the compiler is still loading. */
const PATIENCE = 700;

const UNLOADED = {
  message: "The compiler didn’t load, so your edits aren’t being drawn.",
  repair: "Check your connection, then type again.",
};

export type LiveCompile = {
  /** Forgets an edit that hasn't been drawn yet, and what was said about the last one. */
  cancel: () => void;
};

type Options = {
  editor: Editor;
  note: ProblemNote;
  /** Called with each edit's drawing. */
  onDrawing: (html: string) => void;
};

const load = () => import("./compile");

/** The drawing off the page, to see what it needs before it is shown. */
function figureIn(html: string): Element {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  return holder;
}

async function draw(text: string): Promise<Compiled> {
  try {
    const { compile } = await load();
    const result = await compile(text, "write-live");
    if (result.ok) await preparePlayers(figureIn(result.drawing.html), "the writing section");
    return result;
  } catch (error) {
    console.error("The writing section couldn't run Relay's compiler.", error);
    return { ok: false, problem: UNLOADED };
  }
}

function show(result: Compiled, { editor, note, onDrawing }: Options): void {
  note.clear();
  if (result.ok) {
    onDrawing(result.drawing.html);
    return;
  }
  editor.markError(result.problem.line);
  note.problem(result.problem);
  editor.keepCaretInView();
}

/** Starts listening. The compiler loads when the reader first enters the file. */
export function compileLive(options: Options): LiveCompile {
  const { editor, note } = options;
  let edit = 0;
  let pause: ReturnType<typeof setTimeout> | undefined;
  let patience: ReturnType<typeof setTimeout> | undefined;

  function forget() {
    edit++;
    clearTimeout(pause);
    clearTimeout(patience);
  }

  async function redraw() {
    const current = edit;
    patience = setTimeout(() => note.say("Loading the compiler."), PATIENCE);
    const result = await draw(editor.text());
    if (current !== edit) return;
    clearTimeout(patience);
    show(result, options);
  }

  editor.onFocus(() => {
    // The first edit loads it again and reports a failure, once there is something to draw.
    load().catch((error: unknown) => console.warn("Relay's compiler didn't load early.", error));
  });
  editor.onEdit(() => {
    forget();
    pause = setTimeout(redraw, PAUSE);
  });
  return {
    cancel() {
      forget();
      note.clear();
    },
  };
}
