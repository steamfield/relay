/** Every way a command can fail, with its exit code. Each says what happened and what to do about it. */

import { Cause, Schema } from "effect";
import { CliError } from "effect/cli";
import { usageOf } from "./usage";

const fields = {
  message: Schema.String,
  repair: Schema.String,
  /** The code of the library diagnostic behind this error, such as E_CONFLICT. */
  diagnostic: Schema.optionalKey(Schema.String),
};

export class Usage extends Schema.TaggedError<Usage>()("Usage", fields) {}
export class InputError extends Schema.TaggedError<InputError>()("InputError", {
  ...fields,
  cause: Schema.optionalKey(Schema.Unknown),
}) {}
export class BrowserMissing extends Schema.TaggedError<BrowserMissing>()(
  "BrowserMissing",
  fields,
) {}
export class BrowserFailed extends Schema.TaggedError<BrowserFailed>()("BrowserFailed", fields) {}
export class OpenFailed extends Schema.TaggedError<OpenFailed>()("OpenFailed", fields) {}
export class RenameRefused extends Schema.TaggedError<RenameRefused>()("RenameRefused", fields) {}
/** The document cannot be split or extended as requested. */
export class EditRefused extends Schema.TaggedError<EditRefused>()("EditRefused", fields) {}
export class Ambiguous extends Schema.TaggedError<Ambiguous>()("Ambiguous", fields) {}
export class NoPlayground extends Schema.TaggedError<NoPlayground>()("NoPlayground", fields) {}
export class NotLinkable extends Schema.TaggedError<NotLinkable>()("NotLinkable", fields) {}
export class SkillConflict extends Schema.TaggedError<SkillConflict>()("SkillConflict", fields) {}
export class Interrupted extends Schema.TaggedError<Interrupted>()("Interrupted", fields) {}
export class Defect extends Schema.TaggedError<Defect>()("Defect", {
  ...fields,
  stack: Schema.optionalKey(Schema.String),
}) {}
/** Whoever read the output has stopped, as `head` does. It isn't a failure and prints nothing. */
export class BrokenPipe extends Schema.TaggedError<BrokenPipe>()("BrokenPipe", {}) {}

const errorClasses = [
  Usage,
  InputError,
  BrowserMissing,
  BrowserFailed,
  OpenFailed,
  RenameRefused,
  EditRefused,
  Ambiguous,
  NoPlayground,
  NotLinkable,
  SkillConflict,
  Interrupted,
  Defect,
  BrokenPipe,
] as const;
export type AppError = InstanceType<(typeof errorClasses)[number]>;
export type PrintedError = Exclude<AppError, BrokenPipe>;

/** 1 means the document needs fixing. 2 means the command couldn't run. */
export const exitCodes = {
  Usage: 2,
  InputError: 2,
  BrowserMissing: 2,
  BrowserFailed: 2,
  OpenFailed: 2,
  RenameRefused: 1,
  EditRefused: 1,
  Ambiguous: 2,
  NoPlayground: 2,
  NotLinkable: 1,
  SkillConflict: 2,
  Interrupted: 130,
  Defect: 2,
  BrokenPipe: 0,
} as const satisfies Record<AppError["_tag"], number>;

const nameOf = ({ kind, option }: CliError.InvalidValue) =>
  kind === "flag" ? `--${option}` : `<${option}>`;

function whatWentWrong(error: CliError.CliError): string {
  switch (error._tag) {
    case "UnrecognizedOption":
      return `There is no option ${error.option}.`;
    case "DuplicateOption":
      return `The option ${error.option} was given twice.`;
    case "MissingOption":
      return `The option --${error.option} is missing.`;
    case "MissingArgument":
      return `The <${error.argument}> argument is missing.`;
    case "UnexpectedArgument":
      return `Unexpected argument ${error.arguments.map((value) => `"${value}"`).join(" ")}.`;
    case "InvalidValue":
      if (error.value === "") return `${nameOf(error)} needs a value.`;
      return `"${error.value}" doesn’t work for ${nameOf(error)}. Expected ${error.expected}.`;
    case "UnknownSubcommand":
      return `There is no command "${error.subcommand}".`;
    default:
      return error.message;
  }
}

function usageError(error: CliError.CliError): Usage {
  const help = error._tag === "ShowHelp" ? error : undefined;
  const [reason] = help?.errors ?? [error];
  return new Usage({
    message: reason ? whatWentWrong(reason) : "No command was given.",
    repair: usageOf(help?.commandPath ?? []),
  });
}

function defect(thrown: unknown): Defect {
  const reason = thrown instanceof Error ? thrown.message : String(thrown);
  return new Defect({
    message: `Relay hit a bug. ${reason}`,
    repair: "Set RELAY_DEBUG=1 and run it again to see where.",
    ...(thrown instanceof Error && thrown.stack && { stack: thrown.stack }),
  });
}

/** Turns whatever stopped a command into the one error to report. */
export function failure(cause: Cause.Cause<unknown>): AppError {
  if (Cause.hasInterruptsOnly(cause))
    return new Interrupted({ message: "Interrupted.", repair: "Run it again." });
  const died = cause.reasons.find(Cause.isDieReason);
  if (died) return defect(died.defect);
  const error = cause.reasons.find(Cause.isFailReason)?.error;
  const known = errorClasses.some((ErrorClass) => error instanceof ErrorClass);
  if (known) return error as AppError;
  return CliError.isCliError(error) ? usageError(error) : defect(error);
}
