/** The arguments and flags that more than one command takes. */

import { Effect } from "effect";
import { Argument, CliError, Flag } from "effect/cli";
import { themeNames, themesInWords } from "../core/themes";

export const file = Argument.String("file").pipe(
  Argument.withDescription("A Markdown file, or - to read stdin"),
);

/** A flag that takes digits only, so 640.5 and 1e3 are refused instead of rounded. */
export const wholeNumber = (name: string, from: number, to: number, expected: string) =>
  Flag.String(name).pipe(
    Flag.mapEffect((value) =>
      /^\d+$/.test(value) && Number(value) >= from && Number(value) <= to
        ? Effect.succeed(Number(value))
        : Effect.fail(new CliError.InvalidValue({ option: name, value, expected, kind: "flag" })),
    ),
  );

/** The look of the diagrams in a sheet or preview. */
export const theme = Flag.Literals("theme", themeNames).pipe(
  Flag.withDefault("switchboard" as const),
  Flag.withDescription(themesInWords),
);

/** The width, in pixels, that a site gives a diagram. */
export const width = wholeNumber(
  "width",
  480,
  1088,
  "a whole number of pixels from 480 to 1088",
).pipe(
  Flag.withDefault(1088),
  Flag.withMetavar("px"),
  Flag.withDescription("The width your site gives a diagram, 480 to 1088. 1088 by default"),
);
