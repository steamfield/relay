/** Redraws the diagram from what the reader types, and says what is wrong when it can't be drawn. */
import { preparePlayers } from "../demo/players";
import type { Problem } from "../diagrams/problem";
import type { Compiled, compile } from "./compile";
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
  /** Draws the file as it is now, without waiting for a pause. */
  draw: () => void;
};

type Source = {
  /** Unique on the page. The drawing's element ids start with it. */
  id: string;
  /** Names the editor in a logged error, as in "the writing section". */
  label: string;
  /** The Markdown file the text stands for, when the reader edits only part of one. */
  toFile?: (text: string) => { markdown: string; linesBefore: number };
  /** The reader's own. One Relay can't use is a problem. */
  colors?: Parameters<typeof compile>[2];
};

const load = () => import("./compile");

type Options = Source & {
  editor: Editor;
  note: ProblemNote;
  /** Called with each edit's drawing. */
  onDrawing: (html: string) => void;
};

/** The drawing off the page, to see what it needs before it is shown. */
function figureIn(html: string): Element {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  return holder;
}

/** Compiles `text` and loads what its drawing needs to play. A failure to load is a problem like any other. */
export async function draw(text: string, { id, label, toFile, colors }: Source): Promise<Compiled> {
  try {
    const { compile } = await load();
    const { markdown, linesBefore } = toFile?.(text) ?? { markdown: text, linesBefore: 0 };
    const result = await compile(markdown, id, colors);
    const inText = (problem: Problem): Problem =>
      problem.line === undefined ? problem : { ...problem, line: problem.line - linesBefore };
    if (!result.ok) return { ok: false, problem: inText(result.problem) };
    await preparePlayers(figureIn(result.drawing.html), label);
    return { ...result, warnings: result.warnings.map(inText) };
  } catch (error) {
    console.error(`Relay's compiler couldn't run for ${label}.`, error);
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
    const result = await draw(editor.text(), options);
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
    draw() {
      forget();
      redraw();
    },
  };
}
