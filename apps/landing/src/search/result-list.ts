/** Draws the pages found into the dialog's list, from the two templates in SearchDialog.astro. */
import { find } from "../dom/find";
import type { FoundPage, FoundPlace } from "./found-page";
import type { TextRun } from "./marked-text";

export type ResultTemplates = { page: HTMLTemplateElement; section: HTMLTemplateElement };

/** A run becomes a text node, so nothing in a page or a query can turn into markup. */
function nodeOf({ text, found }: TextRun): Node {
  if (!found) return document.createTextNode(text);
  const mark = document.createElement("mark");
  mark.textContent = text;
  return mark;
}

function optionFrom(template: HTMLTemplateElement, place: FoundPlace): HTMLAnchorElement {
  const copy = document.importNode(template.content, true);
  const option = find<HTMLAnchorElement>(copy, "[role=option]");
  option.href = place.href;
  find(option, "[data-title]").append(...place.title.map(nodeOf));
  const excerpt = find(option, "[data-excerpt]");
  if (place.excerpt.length > 0) excerpt.append(...place.excerpt.map(nodeOf));
  else excerpt.remove();
  return option;
}

/** Replaces what the list shows. Returns its options from top to bottom. */
export function drawResults(
  list: HTMLElement,
  pages: readonly FoundPage[],
  templates: ResultTemplates,
): HTMLAnchorElement[] {
  const groups = pages.map((page) => {
    const group = document.createElement("div");
    group.role = "group";
    group.ariaLabel = page.name;
    group.append(
      optionFrom(templates.page, page),
      ...page.sections.map((section) => optionFrom(templates.section, section)),
    );
    return group;
  });
  list.replaceChildren(...groups);
  const options = [...list.querySelectorAll<HTMLAnchorElement>("[role=option]")];
  for (const [index, option] of options.entries()) option.id = `${list.id}-${index}`;
  return options;
}
