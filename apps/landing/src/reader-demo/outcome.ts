/** Sorts what the reader answers to an update into what the demo has to do about it. */
import type { Reader } from "@steamfield/relay/reader";
import { type Problem, problemOf } from "../diagrams/problem";

/** What `update` resolves to. */
type Answer = Awaited<ReturnType<Reader["update"]>>;

/** What became of one update. */
export type Outcome =
  | { kind: "shown" }
  /** A newer update took its place, and that one has an outcome of its own. */
  | { kind: "replaced" }
  /** Relay can't show the document at all. A broken diagram is not this: the reader shows its error. */
  | { kind: "refused"; problem: Problem }
  /** Code the reader needs didn't arrive. */
  | { kind: "unloaded"; cause: unknown };

/** The outcome of one update. */
export function outcomeOf(answer: Answer): Outcome {
  const diagnostics = answer.ok ? answer.value.diagnostics : answer.diagnostics;
  // A document can also open with one diagram missing, because only that diagram's code didn't arrive.
  if (diagnostics.some(({ code }) => code === "E_RUNTIME"))
    return { kind: "unloaded", cause: diagnostics };
  if (answer.ok) return { kind: "shown" };
  const [first] = diagnostics;
  if (!first) return { kind: "unloaded", cause: new Error("The reader gave no reason.") };
  if (first.code === "E_CANCELLED") return { kind: "replaced" };
  return { kind: "refused", problem: problemOf(first) };
}
