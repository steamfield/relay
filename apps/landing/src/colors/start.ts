/** Connects the colors guide's palettes, fields, drawing and printed object. */
import { copyOnPress } from "../components/copy-text";
import { find } from "../dom/find";
import { followSwitch } from "../dom/follow-switch";
import type { Compiled } from "../live/compile";
import { type Advice, showAdvice } from "./advice";
import { printColors, withChange } from "./choice";
import { followPageTheme, pageTheme } from "./page-theme";
import { type Colors, type Palette, paletteOf, type Role } from "./palettes";
import { createRecompile } from "./recompile";
import { createRoleFields } from "./role-fields";
import { colorOf, recolor, variablesIn } from "./variables";

/** How long the reader must pause in a text field before Relay reads the color, in milliseconds. */
const TYPING_PAUSE = 400;

/** The colors on the drawing, and what the reader has asked for since. */
type State = {
  palette: Palette;
  drawn: Colors;
  variables: string;
  wanted: Colors;
  advice: Advice;
};

/** A palette as it was published, with its variables from its button in `panel`. */
function untouched(panel: HTMLElement, palette: Palette): State {
  const button = find<HTMLInputElement>(panel, `[data-choice][value="${palette.id}"]`);
  const { colors } = palette;
  const variables = button.dataset.variables ?? "";
  return { palette, drawn: colors, variables, wanted: colors, advice: { warnings: [] } };
}

/**
 * Starts the demo.
 * @throws {Error} When one of its pieces is missing.
 */
export function startColorsDemo(): void {
  const demo = find(document, "[data-colors-demo]");
  const panel = find(demo, "[data-colors-panel]");
  const drawing = find(demo, "[data-colors-drawing]");
  const adviceBox = find(panel, "[data-colors-advice]");
  const code = find(panel, "[data-colors-code]");
  const fields = createRoleFields(panel, change);
  const recompile = createRecompile({
    markdown: demo.dataset.markdown ?? "",
    onResult,
    onSlow: () => update({ advice: { ...state.advice, loading: true } }),
  });
  let state = untouched(
    panel,
    paletteOf(find<HTMLInputElement>(panel, "[data-choice]:checked").value),
  );

  /** The colors Relay refused last. */
  let refused: Colors | undefined;

  function update(changed: Partial<State>) {
    state = { ...state, ...changed };
    const { drawn, variables, wanted, advice } = state;
    recolor(drawing, variables);
    code.textContent = printColors(drawn);
    showAdvice(adviceBox, advice);
    fields.show({ mode: pageTheme(), wanted, variables, refusal: advice.problem?.message });
  }

  function pick(palette: Palette) {
    recompile.cancel();
    update(untouched(panel, palette));
  }

  function change(role: Role, value: string, by: "typing" | "picker") {
    const mode = pageTheme();
    const other = mode === "light" ? "dark" : "light";
    const shownInOther = colorOf(state.variables, other, role);
    const wanted = withChange(state.wanted, { mode, role, value }, shownInOther);
    state = { ...state, wanted };
    recompile.request(wanted, by === "typing" ? TYPING_PAUSE : 0);
  }

  /** Takes back what Relay refused. It belongs to the theme the reader has left, where its field is. */
  function dropRefused() {
    const { warnings } = state.advice;
    update({ wanted: state.drawn, advice: { warnings } });
  }

  function onResult(result: Compiled, colors: Colors) {
    const { warnings } = state.advice;
    if (!result.ok) {
      refused = colors;
      update({ advice: { warnings, problem: result.problem } });
      const other = pageTheme() === "light" ? "dark" : "light";
      if (state.wanted === colors && result.problem.message.includes(`${other}.`)) dropRefused();
      return;
    }
    update({
      drawn: colors,
      variables: variablesIn(result.drawing.html),
      advice: { warnings: result.warnings },
    });
  }

  followSwitch(panel, "guide-palette", (id) => pick(paletteOf(id)));
  find(panel, "[data-colors-reset]").addEventListener("click", () => pick(state.palette));
  copyOnPress(find<HTMLButtonElement>(panel, "[data-colors-copy]"), code);
  followPageTheme(() => {
    const { problem, warnings } = state.advice;
    // A newer color is still being checked, and its own answer settles it.
    if (problem && state.wanted !== refused) return update({ advice: { warnings } });
    if (problem) return dropRefused();
    update({});
  });
  panel.classList.remove("invisible");
}
