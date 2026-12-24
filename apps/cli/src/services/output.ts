/**
 * The only writer of stdout and stderr. A result waits until the command has finished, so a command
 * that fails prints its error and nothing else.
 */

import { Context, Effect, Layer } from "effect";
import { BrokenPipe, exitCodes, type PrintedError } from "../errors";

export type Writer = (text: string) => Promise<void>;

const write = (writer: Writer, text: string) =>
  Effect.tryPromise({ try: () => writer(text), catch: (error) => error }).pipe(
    Effect.catch((error) =>
      (error as NodeJS.ErrnoException)?.code === "EPIPE"
        ? Effect.fail(new BrokenPipe())
        : Effect.die(error),
    ),
  );

const success = (value: object) => JSON.stringify({ ok: true, ...value });

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, " ");

/** Where a bug happened. Other errors say all there is to say in their message. */
const stackOf = (error: PrintedError, debug: boolean) =>
  debug && error._tag === "Defect" ? error.stack : undefined;

function envelope(error: PrintedError, debug: boolean) {
  const { _tag, message, repair, diagnostic } = error;
  const stack = stackOf(error, debug);
  return {
    ok: false,
    error: {
      code: _tag,
      message,
      repair,
      ...(diagnostic && { diagnostic }),
      ...(stack && { stack }),
    },
  };
}

export class Output extends Context.Service<
  Output,
  {
    json: boolean;
    setJson: (value: boolean) => Effect.Effect<void>;
    /** Prints what a command found once it has finished: `value` with --json, `text` without. */
    result: (value: object, text: string, exitCode?: 0 | 1) => Effect.Effect<void>;
    /** Prints a Markdown document exactly as it is, or `value` with --json. */
    document: (value: object, markdown: string) => Effect.Effect<void>;
    /** Tells a person something about a command that worked. Dropped with --json. */
    note: (text: string) => Effect.Effect<void>;
    /** Prints the waiting result and returns the exit code. */
    flush: Effect.Effect<number, BrokenPipe>;
    /** Prints an error in place of any result and returns its exit code. */
    error: (error: PrintedError, debug: boolean) => Effect.Effect<number, BrokenPipe>;
  }
>()("relay/Output") {
  static layer = (startsAsJson: boolean, stdout: Writer, stderr: Writer) =>
    Layer.sync(Output, () => {
      let json = startsAsJson;
      let waiting: { text: string; exitCode: 0 | 1 } | undefined;
      let notes: string[] = [];
      return {
        get json() {
          return json;
        },
        setJson: (value) =>
          Effect.sync(() => {
            json = value;
          }),
        result: (value, text, exitCode = 0) =>
          Effect.sync(() => {
            waiting = { text: `${json ? success(value) : text}\n`, exitCode };
          }),
        document: (value, markdown) =>
          Effect.sync(() => {
            waiting = { text: json ? `${success(value)}\n` : markdown, exitCode: 0 };
          }),
        note: (text) =>
          Effect.sync(() => {
            if (!json) notes.push(text);
          }),
        flush: Effect.gen(function* () {
          const shown = notes;
          notes = [];
          for (const text of shown) yield* write(stderr, `${text}\n`);
          if (waiting) yield* write(stdout, waiting.text);
          return waiting?.exitCode ?? 0;
        }),
        error: Effect.fnUntraced(function* (error: PrintedError, debug: boolean) {
          if (json) yield* write(stdout, `${JSON.stringify(envelope(error, debug))}\n`);
          else if (error._tag !== "Interrupted") {
            yield* write(
              stderr,
              `relay: ${oneLine(`${error.message} ${error.repair}`)}
`,
            );
            const stack = stackOf(error, debug);
            if (stack)
              yield* write(
                stderr,
                `${stack}
`,
              );
          }
          return exitCodes[error._tag];
        }),
      };
    });
}
