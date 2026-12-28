/** Arguments for the local preview. */
import { Argument, Command, Flag } from "effect/cli";
import { preview } from "../core/preview";
import { theme, wholeNumber } from "./inputs";

/** Opens and follows local Markdown files. */
export const previewCommand = Command.make(
  "preview",
  {
    // Without one, the page uses the theme that was picked there last.
    theme: theme.pipe(Flag.optional),
    paths: Argument.String("paths").pipe(Argument.atLeast(1)),
    port: wholeNumber("port", 1, 65535, "a port from 1 to 65535").pipe(
      Flag.withDefault(0),
      Flag.withDescription("Listen on this port instead of a free one"),
    ),
    noOpen: Flag.Boolean("no-open").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Print the address without opening a browser"),
    ),
  },
  preview,
).pipe(Command.withDescription("Preview and edit files, folders or quoted patterns until Ctrl-C."));
