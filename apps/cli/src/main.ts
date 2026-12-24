/** Runs one invocation: parses it, runs the command, prints what it found and returns the exit code. */

import { Cause, Console, Effect, Exit } from "effect";
import { CliConfig, CliError, CliOutput, Command, GlobalFlag } from "effect/cli";
import { cli } from "./cli";
import { AppConfig } from "./config";
import { type AppError, exitCodes, failure } from "./errors";
import { Host } from "./services/host";
import { Output } from "./services/output";

/** Says how to print a parsing mistake, which happens before any parsed flag can say so. */
export function jsonRequested(args: readonly string[]): boolean {
  const end = args.indexOf("--");
  const flags = end < 0 ? args : args.slice(0, end);
  // The spellings of yes that Effect's own parser takes.
  return flags.some((flag) => /^--json(=(true|1|y|yes|on))?$/.test(flag));
}

const escapes = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Effect prints help and the version itself. This collects that text so Output can print it. */
function collector(formatter: CliOutput.Formatter) {
  const lines: string[] = [];
  let version: string | undefined;
  const collect = (...values: readonly unknown[]) => {
    lines.push(values.map(String).join(" "));
  };
  const console = new Proxy({} as Console.Console, { get: () => collect });
  return {
    console,
    formatter: {
      ...formatter,
      formatVersion: (_name: string, value: string) => {
        version = value;
        return value;
      },
    },
    result() {
      const text = lines.join("\n").replace(escapes, "").trimEnd();
      if (!text) return undefined;
      return { text, value: version === undefined ? { help: text } : { version } };
    },
  };
}

/** Whether nothing was wrong except that no command was named. */
function onlyNeedsHelp(exit: Exit.Exit<unknown, unknown>): boolean {
  if (Exit.isSuccess(exit)) return false;
  const error = exit.cause.reasons.find(Cause.isFailReason)?.error;
  return CliError.isCliError(error) && error._tag === "ShowHelp" && error.errors.length === 0;
}

const report = Effect.fnUntraced(function* (error: AppError) {
  if (error._tag === "BrokenPipe") return 0;
  const output = yield* Output;
  const { debug } = yield* AppConfig;
  const printed = yield* Effect.exit(output.error(error, debug));
  if (Exit.isSuccess(printed)) return printed.value;
  return failure(printed.cause)._tag === "BrokenPipe" ? 0 : exitCodes.Defect;
});

export const main = Effect.fn("main")(function* (
  args: readonly string[],
  program?: Effect.Effect<void, unknown, Command.Environment | Command.Services<typeof cli>>,
) {
  const host = yield* Host;
  const output = yield* Output;
  const framework = collector(yield* CliOutput.Formatter);
  const command =
    program ?? Command.runWith(cli, { version: host.version, renderErrors: false })(args);
  return yield* Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        restore(
          command.pipe(
            Effect.provideService(Console.Console, framework.console),
            Effect.provideService(CliOutput.Formatter, framework.formatter),
            Effect.provide(CliConfig.layer({ builtIns: [GlobalFlag.Help, GlobalFlag.Version] })),
          ),
        ),
      );
      const help = framework.result();
      if (onlyNeedsHelp(exit) && help && !output.json) {
        yield* output.note(help.text);
        yield* Effect.exit(output.flush);
        return 2;
      }
      if (Exit.isFailure(exit)) return yield* report(failure(exit.cause));
      if (help) yield* output.result(help.value, help.text);
      const flushed = yield* Effect.exit(output.flush);
      return Exit.isSuccess(flushed) ? flushed.value : yield* report(failure(flushed.cause));
    }),
  );
});
