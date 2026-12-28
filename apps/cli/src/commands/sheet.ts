import { Effect } from "effect";
import { CliError, Command, Flag } from "effect/cli";
import { sheet } from "../core/sheet";
import { file, theme, width } from "./inputs";

const out = Flag.String("out").pipe(
  Flag.mapEffect((value) =>
    value
      ? Effect.succeed(value)
      : Effect.fail(
          new CliError.InvalidValue({ option: "out", value, expected: "a folder", kind: "flag" }),
        ),
  ),
  Flag.withMetavar("folder"),
  Flag.withDescription("Where to write index.html and the pictures"),
);
const png = Flag.Boolean("png").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Also save a picture of every diagram, using Chrome or Edge"),
);
const phone = Flag.Boolean("phone").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Draw them as a phone shows them"),
);
const mode = Flag.Literals("mode", ["light", "dark"]).pipe(
  Flag.withDefault("light" as const),
  Flag.withDescription("Draw in light or dark mode. Light by default"),
);

const look = theme.pipe(Flag.withDefault("switchboard" as const));

export const sheetCommand = Command.make(
  "sheet",
  { file, out, png, width, phone, mode, theme: look },
  sheet,
).pipe(
  Command.withDescription("Write one page with every diagram, and a picture of each with --png."),
);
