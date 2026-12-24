/** Calls the Relay library from a command. */

import { Effect } from "effect";
import type { Diagnostic, Result } from "relay-diagrams";
import { InputError } from "../errors";

// Loaded when a command needs them, so help and the guide don't wait for a layout engine.
export const author = Effect.promise(() => import("relay-diagrams/author"));
export const link = Effect.promise(() => import("relay-diagrams/link"));
export const markdown = Effect.promise(() => import("relay-diagrams/markdown"));
export const publish = Effect.promise(() => import("relay-diagrams/publish"));

/** For a document the library can’t read at all, such as an empty one. */
export const unusable = ({ message, repair, code }: Diagnostic) =>
  new InputError({ message, repair, diagnostic: code });

/** Returns what a library function made, or fails with the error made from its first diagnostic. */
export function accepted<A, E>(
  result: Result<A>,
  refused: (found: Diagnostic) => E,
): Effect.Effect<A, E> {
  if (result.ok) return Effect.succeed(result.value);
  const [first] = result.diagnostics;
  return first
    ? Effect.fail(refused(first))
    : Effect.die(new Error("The library refused this without saying why."));
}
