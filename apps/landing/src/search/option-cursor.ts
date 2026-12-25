/** Which option of the list Enter follows. The field keeps the focus and names the option to a screen reader. */

export type OptionCursor = {
  /** Takes a new set of options and starts at the first. */
  reset: (options: readonly HTMLAnchorElement[]) => void;
  /** Goes on by one, or back, and around at the ends. */
  move: (by: 1 | -1) => void;
  /** Goes to the option under the pointer, without scrolling the list away from it. */
  point: (target: EventTarget | null) => void;
  /** Follows the current option's link. */
  follow: () => void;
};

/** Puts a cursor on a combobox's options. */
export function createOptionCursor(field: HTMLInputElement): OptionCursor {
  let options: readonly HTMLAnchorElement[] = [];
  let current: HTMLAnchorElement | undefined;

  function select(next: HTMLAnchorElement | undefined) {
    if (current) current.ariaSelected = "false";
    current = next;
    if (!current) return field.removeAttribute("aria-activedescendant");
    current.ariaSelected = "true";
    field.setAttribute("aria-activedescendant", current.id);
  }

  return {
    reset(next) {
      options = next;
      field.ariaExpanded = String(options.length > 0);
      select(options[0]);
    },
    move(by) {
      if (!current) return;
      select(options.at((options.indexOf(current) + by) % options.length));
      current.scrollIntoView({ block: "nearest" });
    },
    point(target) {
      const option = options.find((each) => target instanceof Node && each.contains(target));
      if (option && option !== current) select(option);
    },
    follow: () => current?.click(),
  };
}
