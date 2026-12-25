import { expect, test } from "vitest";
import { asksForSearch, isApple } from "./shortcuts";

const key = (key: string, held: Partial<KeyboardEvent> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  ...held,
});
const reading = { typing: false, apple: true };
const typing = { typing: true, apple: true };

test.each([
  ["⌘K", key("k", { metaKey: true }), typing],
  ["⌘K with Caps Lock on", key("K", { metaKey: true }), reading],
  ["Ctrl+K", key("k", { ctrlKey: true }), reading],
  [
    "Ctrl+K in a field where that key has no use of its own",
    key("k", { ctrlKey: true }),
    { typing: true, apple: false },
  ],
  ["a slash", key("/"), reading],
  ["a slash on a keyboard that needs Shift for it", key("/", { shiftKey: true }), reading],
])("%s opens the search", (_name, pressed, where) => {
  expect(asksForSearch(pressed, where)).toBe(true);
});

test.each([
  ["a slash in a field", key("/"), typing],
  ["⌘/", key("/", { metaKey: true }), reading],
  ["the letter k", key("k"), reading],
  [
    "Ctrl+K in a field on a Mac, which deletes to the end of the line",
    key("k", { ctrlKey: true }),
    typing,
  ],
  ["⌘⇧K", key("k", { metaKey: true, shiftKey: true }), reading],
  ["⌃⌘K", key("k", { metaKey: true, ctrlKey: true }), reading],
  ["⌥⌘K", key("k", { metaKey: true, altKey: true }), reading],
  ["a slash that is part of a composed character", key("/", { isComposing: true }), reading],
])("%s doesn't", (_name, pressed, where) => {
  expect(asksForSearch(pressed, where)).toBe(false);
});

test("Apple devices are told apart by what browsers call them", () => {
  expect(["MacIntel", "iPhone", "iPad", "Win32", "Linux x86_64"].filter(isApple)).toEqual([
    "MacIntel",
    "iPhone",
    "iPad",
  ]);
});
