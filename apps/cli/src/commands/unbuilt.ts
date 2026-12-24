/** A command that later work adds. Help doesn't list it, and running it says so. */

import { Effect } from "effect";
import { Argument, Command } from "effect/cli";
import { Usage } from "../errors";

export const unbuilt = <const Name extends string>(name: Name) =>
  Command.make(name, { rest: Argument.String("argument").pipe(Argument.variadic()) }, () =>
    Effect.fail(
      new Usage({
        message: "This command isn’t built yet.",
        repair: "Run relay --help to see the ones that are.",
      }),
    ),
  ).pipe(Command.unlisted);
