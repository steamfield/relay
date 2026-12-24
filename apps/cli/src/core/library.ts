/** Calls the Relay library from a command. */

import { Effect } from "effect";
import type { Result } from "relay-diagrams";
import { InputError } from "../errors";

/** Loaded when a command needs it, so help and the guide don't wait for a layout engine. */
export const author = Effect.promise(() => import("relay-diagrams/author"));

/** Returns what a library function made, or fails with its own message and repair. */
export const accepted = <A>(result: Result<A>): Effect.Effect<A, InputError> => {
  if (result.ok) return Effect.succeed(result.value);
  const [first] = result.diagnostics;
  if (!first) return Effect.die(new Error("The library refused this without saying why."));
  const { message, repair, code } = first;
  return Effect.fail(new InputError({ message, repair, diagnostic: code }));
};
