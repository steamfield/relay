/** The layers every command runs on, and the step from an Effect to an exit code. */

import { Cause, Effect, Exit, Layer } from "effect";
import { AppConfig, type Environment } from "./config";
import { Finder } from "./services/finder";
import { Output, type Writer } from "./services/output";
import { Source } from "./services/source";

export const AppLayer = (env: Environment, json: boolean, stdout: Writer, stderr: Writer) =>
  Layer.mergeAll(
    Source.layer,
    Finder.layer,
    Output.layer(json, stdout, stderr),
    AppConfig.layer(env),
  );

export async function runInvocation(program: Effect.Effect<number>, signal?: AbortSignal) {
  const exit = await Effect.runPromiseExit(program, { signal });
  if (Exit.isSuccess(exit)) return exit.value;
  if (Cause.hasInterruptsOnly(exit.cause)) return 130;
  throw Cause.squash(exit.cause);
}
