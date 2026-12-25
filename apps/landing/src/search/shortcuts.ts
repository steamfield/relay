/** Which keys open the search. */

/** Whether the reader is on a Mac, an iPhone or an iPad, where Ctrl+K in a field deletes the rest of its line. */
export const isApple = (platform: string): boolean => /^(mac|iphone|ipad)/i.test(platform);

type Key = Pick<
  KeyboardEvent,
  "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "isComposing"
>;

/**
 * Whether a key press asks for the search: ⌘K, Ctrl+K, or `/` where it isn't text.
 *
 * @param where Whether the key was pressed in something that takes text, and whether this is an Apple device.
 */
export function asksForSearch(key: Key, where: { typing: boolean; apple: boolean }): boolean {
  if (key.isComposing || key.altKey) return false;
  // Some keyboards need Shift for a slash.
  if (key.key === "/") return !where.typing && !key.metaKey && !key.ctrlKey;
  if (key.key.toLowerCase() !== "k" || key.shiftKey || key.metaKey === key.ctrlKey) return false;
  return key.metaKey || !(where.typing && where.apple);
}

/** The inputs that take no text. */
const PRESSED = [
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
];

/** Whether typing on this element enters text. */
export function takesText(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !PRESSED.includes(target.type);
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches("textarea, select");
}
