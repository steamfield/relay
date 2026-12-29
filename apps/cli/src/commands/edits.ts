/** Arguments for moving parts and adding a diagram inside one. */

import { Effect, Option } from "effect";
import { Argument, CliError, Command, Flag } from "effect/cli";
import { editFile } from "../core/edit-file";
import { insideTypes } from "../core/edits";
import { file, wholeNumber } from "./inputs";

const line = wholeNumber("line", 1, Number.MAX_SAFE_INTEGER, "a line number, from 1").pipe(
  Flag.withMetavar("n"),
  Flag.optional,
  Flag.withDescription("The line the diagram starts on, when two have the same path"),
);

function ids(option: string) {
  return Flag.String(option).pipe(
    Flag.mapEffect((value) => {
      const names = value.split(",").map((id) => id.trim());
      if (names.every(Boolean)) return Effect.succeed(names);
      return Effect.fail(
        new CliError.InvalidValue({
          option,
          value,
          kind: "flag",
          expected: "one or more IDs separated by commas",
        }),
      );
    }),
  );
}

/** Moves selected parts into their own view. */
export const extractCommand = Command.make(
  "extract",
  {
    file,
    view: Argument.String("view").pipe(Argument.withDescription("The path of the flowchart")),
    parts: ids("parts").pipe(Flag.withDescription("Part or group IDs separated by commas")),
    id: Flag.String("id").pipe(Flag.withDescription("The ID of the new part")),
    label: Flag.String("label").pipe(
      Flag.optional,
      Flag.withDescription("The name to show, otherwise the group's title or the new ID"),
    ),
    line,
  },
  ({ file, view, parts, id, label, line }) =>
    editFile(file, {
      view,
      parts,
      id,
      label: Option.getOrUndefined(label),
      line: Option.getOrUndefined(line),
    }),
).pipe(Command.withDescription("Move parts of a flowchart into a diagram of their own."));

/** Starts a diagram inside the named part. */
export const addCommand = Command.make(
  "add",
  {
    file,
    part: Argument.String("path.to.part").pipe(
      Argument.withDescription("The path of the part, such as shop.orders"),
    ),
    type: Flag.Literals("type", insideTypes).pipe(
      Flag.withDescription("The type of diagram to add"),
    ),
    neighbors: ids("neighbors").pipe(
      Flag.map((names) => (names.length === 1 && names[0] === "none" ? [] : names)),
      Flag.optional,
      Flag.withDescription("Linked IDs separated by commas, or none. All linked parts by default"),
    ),
    line,
  },
  ({ file, part, type, neighbors, line }) =>
    editFile(file, {
      part,
      type,
      neighbors: Option.getOrUndefined(neighbors),
      line: Option.getOrUndefined(line),
    }),
).pipe(Command.withDescription("Add a diagram inside a part to explain what it does."));
