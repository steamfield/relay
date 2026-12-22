/** The three revision buttons, drawn as linked parts, and the line that explains the one on show. */

/** Returns the function that marks one revision as the one on show, or none. */
export function createRevisionButtons(section: HTMLElement): (index: number | undefined) => void {
  const buttons = section.querySelectorAll<HTMLButtonElement>("[data-revision]");
  const details = section.querySelectorAll("[data-revision-detail]");
  return (index) => {
    buttons.forEach((button, at) => {
      if (at === index) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      details[at]?.toggleAttribute("data-current", at === index);
    });
  };
}
