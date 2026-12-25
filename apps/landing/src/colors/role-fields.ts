/** The fields for each role: they show the colors of the theme on screen and report the reader's changes. */
import { find } from "../dom/find";
import { editedRoles } from "./choice";
import type { Colors, Mode, Role } from "./palettes";
import { colorOf } from "./variables";

/** The only notation a color picker takes. */
const HEX = /^#[0-9a-f]{6}$/i;

type Shown = {
  mode: Mode;
  /** What the reader asked for, as they wrote it. */
  wanted: Colors;
  /** The variables of the colors on the drawing. They fill in what `wanted` leaves out. */
  variables: string;
  /** Relay's reason for refusing a color, which names its theme and role. */
  refusal: string | undefined;
};

export type RoleFields = { show: (shown: Shown) => void };

/** A change by typing is only finished after a pause. One from the color picker is complete. */
type OnChange = (role: Role, value: string, by: "typing" | "picker") => void;

/** Takes over the fields in `panel`, which are empty until the first `show`. */
export function createRoleFields(panel: HTMLElement, onChange: OnChange): RoleFields {
  const fields = editedRoles.map((role) => {
    const field = find(panel, `[data-role="${role}"]`);
    const well = find<HTMLInputElement>(field, "[data-role-well]");
    const text = find<HTMLInputElement>(field, "[data-role-text]");
    well.addEventListener("input", () => onChange(role, well.value, "picker"));
    text.addEventListener("input", () => onChange(role, text.value, "typing"));
    return { role, well, text };
  });

  return {
    show({ mode, wanted, variables, refusal }) {
      for (const { role, well, text } of fields) {
        const drawn = colorOf(variables, mode, role);
        const written = wanted[mode]?.[role] ?? drawn;
        // Writing to a field moves the reader's caret, so one that is right stays untouched.
        if (text.value.trim() !== written) text.value = written;
        well.value = HEX.test(written) ? written : drawn;
        text.setAttribute("aria-invalid", String(!!refusal?.includes(`${mode}.${role} `)));
      }
    },
  };
}
