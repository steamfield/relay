import { expect, it } from "vitest";
import { draftOf, editedDraft, kinds, strokesIn } from "./kinds";

const kind = (id: string) => {
  const found = kinds.find((one) => one.id === id);
  if (!found) throw new Error(`There is no ${id}.`);
  return found;
};

it("erases the end of a line before typing the new one", () => {
  const plan = kind("gantt");
  const lineAt = (strokes: number) => {
    const { lines, added } = draftOf(plan, strokes);
    return lines.slice(added.from, added.to);
  };
  const line = "  Pipes and wiring :active, pipes, after out, ";
  expect([1, 2, 3, 4].map(lineAt)).toEqual([[`${line}5`], [line], [`${line}9`], [`${line}9d`]]);
});

it("marks only the new line when an edit adds one", () => {
  const { lines, added } = editedDraft(kind("state"));
  expect(lines.slice(added.from, added.to)).toEqual(["  Refused --> Requested: ask again"]);
  expect(lines).toHaveLength(kind("state").source.split("\n").length + 1);
});

it("leaves the published lines alone before the first key and in a kind without an edit", () => {
  for (const one of kinds) expect(draftOf(one).lines.join("\n")).toBe(one.source);
  expect(editedDraft(kind("git")).lines.join("\n")).toBe(kind("git").source);
});

it("changes every kind the demonstration goes through", () => {
  const shown = kinds.filter(({ edit }) => edit);
  expect(shown.length).toBeGreaterThan(2);
  for (const one of shown) {
    expect(one.edit && strokesIn(one.edit)).toBeGreaterThan(0);
    expect(editedDraft(one).lines.join("\n")).not.toBe(one.source);
  }
});
