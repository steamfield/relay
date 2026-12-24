import { Argument, Command, Flag } from "effect/cli";
import { rename } from "../core/rename";
import { file } from "./inputs";

const part = Argument.String("path.to.part").pipe(
  Argument.withDescription("The part: its diagram’s path, a dot and its ID, such as shop.orders"),
);
const next = Argument.String("new-id").pipe(Argument.withDescription("The ID to give it"));
const line = Flag.Int("line").pipe(
  Flag.optional,
  Flag.withDescription("The line the diagram starts on, when two have the same path"),
);

export const renameCommand = Command.make("rename", { file, part, next, line }, rename).pipe(
  Command.withDescription("Change a part’s ID everywhere the file uses it."),
);
