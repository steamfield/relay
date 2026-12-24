import { Command } from "effect/cli";
import { link } from "../core/link";
import { file } from "./inputs";

export const linkCommand = Command.make("link", { file }, link).pipe(
  Command.withDescription(
    "Print a Playground link that holds the file’s diagrams and the comments in them, without the text around them.",
  ),
);
