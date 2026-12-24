import { Command } from "effect/cli";
import { open } from "../core/link";
import { file } from "./inputs";

export const openCommand = Command.make("open", { file }, open).pipe(
  Command.withDescription("Open the file’s diagrams in Playground, in your browser."),
);
