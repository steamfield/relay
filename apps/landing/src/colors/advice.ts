/** What Relay says about the reader's colors: why it can't use one, or which are hard to read. */
import type { Problem } from "../diagrams/problem";

export type Advice = {
  /** About the colors on the drawing. */
  warnings: readonly Problem[];
  /** Why newer colors aren't on the drawing. It is shown instead of the warnings. */
  problem?: Problem;
  /** The compiler is still on its way. */
  loading?: boolean;
};

function note(first: string, second = ""): HTMLElement {
  const box = document.createElement("p");
  box.className =
    "bg-relay-waiting text-relay-on-waiting rounded-part px-3 py-2.5 text-sm leading-snug";
  const title = document.createElement("strong");
  title.className = "block font-semibold";
  title.textContent = first;
  box.append(title, second);
  return box;
}

function notesFor({ warnings, problem, loading }: Advice): HTMLElement[] {
  if (loading) return [note("Loading the compiler.")];
  if (problem)
    return [note(problem.message, `${problem.repair} The drawing keeps the last working colors.`)];
  return warnings.map(({ message, repair }) => note(message, repair));
}

/** Puts the advice in `box`. The same advice stays as it is, so a screen reader says it once. */
export function showAdvice(box: HTMLElement, advice: Advice): void {
  const notes = notesFor(advice);
  if (notes.map(({ textContent }) => textContent).join("") === box.textContent) return;
  box.replaceChildren(...notes);
}
