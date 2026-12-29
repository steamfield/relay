/** Opens a Playground link in a browser. */
import { Command } from "effect/cli";
import { open } from "../core/link";
import { linkInputs } from "./link";

/** Opens the document at the requested view and step. */
export const openCommand = Command.make("open", linkInputs, open).pipe(
  Command.withDescription("Open the file’s diagrams in Playground, in your browser."),
);
