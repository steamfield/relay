/** Connects the themes guide's choices, drawing and printed option. */
import { copyOnPress } from "../components/copy-text";
import { find } from "../dom/find";
import {
  type Choice,
  type Details,
  detailNames,
  detailRows,
  printTheme,
  themeOption,
  untouched,
} from "./choices";
import type { Drawn, ExampleDrawing } from "./draw-example";
import { examples } from "./examples";
import { themeOf } from "./themes";

/** How long the compiler may take to load before the page says that it is, in milliseconds. */
const PATIENCE = 700;

/** Reloading is what works everywhere: some browsers don't ask again for a script that failed to load. */
const UNLOADED = {
  message: "The compiler didn’t load, so the drawing stays as it was.",
  repair: "Check your connection, then reload the page.",
};

/** Draws a choice. It loads the compiler the first time, and a failure to load is a problem like any other. */
async function draw(choice: Choice): Promise<Drawn> {
  try {
    const { drawExample } = await import("./draw-example");
    return await drawExample(choice.example, themeOption(choice));
  } catch (error) {
    console.error("Relay's compiler couldn't run for the themes guide.", error);
    return { ok: false, problem: UNLOADED };
  }
}

/** Puts a drawing in the place of the last one. Returns whether it looks any different. */
function put(host: HTMLElement, { svgs, fit, style, print }: ExampleDrawing): boolean {
  const map = find(host, "[data-themes-map]");
  const before = map.innerHTML;
  map.innerHTML = svgs;
  map.dataset.fit = fit;
  host.style.cssText = style;
  if (print) host.dataset.print = print;
  else delete host.dataset.print;
  return map.innerHTML !== before;
}

/** The radio buttons as a choice, and a choice as radio buttons. */
function createControls(panel: HTMLElement) {
  const chosen = (name: string) => find<HTMLInputElement>(panel, `[name="guide-${name}"]:checked`);
  const option = (name: string, value: string) =>
    find<HTMLInputElement>(panel, `[name="guide-${name}"][value="${value}"]`);
  const example = () => chosen("example").value as Choice["example"];

  return {
    /** The chosen theme as it comes. */
    untouched(): Choice {
      const { value, dataset } = chosen("theme");
      const own: Details = JSON.parse(dataset.details ?? "");
      return untouched(themeOf(value).id, own, example());
    },
    /** What is chosen now, on top of the theme `last` has. */
    read(last: Choice): Choice {
      const details = Object.fromEntries(detailNames.map((name) => [name, chosen(name).value]));
      return { ...last, details: details as Details, example: example() };
    },
    show({ theme, own, details, example }: Choice) {
      option("theme", theme).checked = true;
      option("example", example).checked = true;
      for (const name of detailNames) {
        option(name, details[name]).checked = true;
        for (const input of panel.querySelectorAll<HTMLInputElement>(`[name="guide-${name}"]`))
          find(input.parentElement ?? panel, "[data-own]").hidden = input.value !== own[name];
      }
    },
  };
}

/** What a screen reader hears once the drawing for a changed control is there. */
function redrawn(control: string, { theme, details, example }: Choice): string {
  if (control === "example") return `Redrawn as ${examples[example].spoken}.`;
  const name = detailNames.find((one) => one === control);
  if (!name) return `Redrawn in ${themeOf(theme).name}.`;
  const labels: Record<string, string> = detailRows[name].labels;
  return `Redrawn ${detailRows[name].spoken(labels[details[name]] ?? details[name])}.`;
}

/**
 * Starts the demo.
 * @throws {Error} When one of its pieces is missing.
 */
export function startThemesDemo(): void {
  const demo = find(document, "[data-themes-demo]");
  const panel = find(demo, "[data-themes-panel]");
  const drawing = find(demo, "[data-themes-drawing]");
  const code = find(panel, "[data-themes-code]");
  const status = find(panel, "[data-themes-status]");
  const controls = createControls(panel);
  /** What the drawing on the page shows. */
  let drawn = controls.untouched();
  /** What the reader asked for last, which may still be on its way. */
  let wanted = drawn;

  /** @param seen Leave it out for what the drawing already shows to someone who can see it. */
  function say(message: string, seen = false) {
    status.classList.toggle("sr-only", !seen);
    status.textContent = message;
  }

  async function choose(choice: Choice, control: string) {
    wanted = choice;
    controls.show(choice);
    const patience = setTimeout(
      () => choice === wanted && say("Loading the compiler.", true),
      PATIENCE,
    );
    const result = await draw(choice);
    clearTimeout(patience);
    if (choice !== wanted) return;
    if (!result.ok) {
      // The controls go back too. A radio button that stayed chosen couldn't be chosen again.
      wanted = drawn;
      controls.show(drawn);
      return say(`${result.problem.message} ${result.problem.repair}`, true);
    }
    const isDetail = detailNames.some((name) => name === control);
    drawn = choice;
    code.textContent = printTheme(choice);
    drawing.setAttribute("aria-label", examples[choice.example].shows);
    if (put(drawing, result.drawing) || !isDetail) return say(redrawn(control, choice));
    const kind = examples[choice.example].spoken;
    say(`That looks the same in ${kind}. Another diagram shows the difference.`, true);
  }

  panel.addEventListener("change", ({ target }) => {
    if (!(target instanceof HTMLInputElement)) return;
    const control = target.name.replace("guide-", "");
    choose(control === "theme" ? controls.untouched() : controls.read(wanted), control);
  });
  find(panel, "[data-themes-reset]").addEventListener("click", () =>
    choose(controls.untouched(), "theme"),
  );
  copyOnPress(find<HTMLButtonElement>(panel, "[data-themes-copy]"), code);
  panel.classList.remove("invisible");
}
