/** The file and optional starting point shared by link and open. */
import { Effect } from "effect";
import { CliError, Command, Flag } from "effect/cli";
import { link } from "../core/link";
import { file } from "./inputs";

const target = (option: string, description: string) =>
  Flag.String(option).pipe(
    Flag.mapEffect((value) =>
      value.trim()
        ? Effect.succeed(value)
        : Effect.fail(
            new CliError.InvalidValue({ option, kind: "flag", value: "", expected: description }),
          ),
    ),
    Flag.optional,
    Flag.withDescription(description),
  );

/** Where to start in the linked document. */
export const linkInputs = {
  file,
  view: target("view", "The view path, such as shop.orders, or line N"),
  step: target("step", "The ID of the step to show"),
};

/** Prints a Playground address. */
export const linkCommand = Command.make("link", linkInputs, link).pipe(
  Command.withDescription(
    "Print a Playground link that holds the file’s diagrams and the comments in them, without the text around them.",
  ),
);
