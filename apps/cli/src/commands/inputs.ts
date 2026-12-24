/** The arguments and flags that more than one command takes. */

import { Effect } from "effect";
import { Argument, CliError, Flag } from "effect/cli";

export const file = Argument.String("file").pipe(
  Argument.withDescription("A Markdown file, or - to read stdin"),
);

/** The width, in pixels, that a site gives a diagram. */
export const width = Flag.String("width").pipe(
  Flag.mapEffect((value) =>
    /^\d+$/.test(value) && Number(value) >= 480 && Number(value) <= 1088
      ? Effect.succeed(Number(value))
      : Effect.fail(
          new CliError.InvalidValue({
            option: "width",
            value,
            expected: "a whole number of pixels from 480 to 1088",
            kind: "flag",
          }),
        ),
  ),
  Flag.withDefault(1088),
  Flag.withMetavar("px"),
  Flag.withDescription("The width your site gives a diagram, 480 to 1088. 1088 by default"),
);
