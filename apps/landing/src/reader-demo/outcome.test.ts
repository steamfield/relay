import type { Reader } from "@steamfield/relay/reader";
import { expect, test } from "vitest";
import { outcomeOf } from "./outcome";

type Answer = Awaited<ReturnType<Reader["update"]>>;

test("a document that opens without a diagram whose code didn't arrive counts as not loaded", () => {
  const missing = {
    code: "E_RUNTIME",
    severity: "error",
    message: "Could not load the code that draws a pie chart.",
    repair: "Check that the page serves every file of its bundle.",
  };
  const answer = { ok: true, value: { diagnostics: [missing] } } as unknown as Answer;
  expect(outcomeOf(answer)).toEqual({ kind: "unloaded", cause: [missing] });
});

test("a document with a broken diagram counts as shown, because the reader says what is wrong", () => {
  const broken = { code: "E_REFERENCE", severity: "error", message: "Unknown node.", repair: "" };
  const answer = { ok: true, value: { diagnostics: [broken] } } as unknown as Answer;
  expect(outcomeOf(answer)).toEqual({ kind: "shown" });
});
