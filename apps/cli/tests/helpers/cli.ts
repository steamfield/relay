/** Runs the command in this process with the real parser and real files, and collects what it prints. */

import { glob, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Layer } from "effect";
import { expect, onTestFinished } from "vitest";
import { jsonRequested, main } from "../../src/main";
import { AppLayer, previewLifecycle, runInvocation } from "../../src/runtime";
import { Host } from "../../src/services/host";

const guides = resolve(import.meta.dirname, "../../../../docs");

/** A folder holding the given files, removed after the test. */
export async function folder(files: Record<string, string | Uint8Array> = {}): Promise<string> {
  const path = await realpath(await mkdtemp(join(tmpdir(), "relay-cli-")));
  onTestFinished(() => rm(path, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) await writeFile(join(path, name), text);
  return path;
}

export interface RunOptions {
  previewPage?: string;
  heartbeatMs?: number;
  afterWrite?: () => Promise<void>;
  logged?: (line: string) => void;
  signal?: AbortSignal;
  printed?: (line: string) => void;
  program?: Parameters<typeof main>[1];
  /** The folder that relative paths start from. */
  cwd?: string;
  env?: Record<string, string>;
  stdin?: string | Uint8Array;
  openUrl?: (url: string) => Promise<void>;
}

/** Returns the exit code and exactly what each stream got. */
export async function relay(args: string[], options: RunOptions = {}) {
  let stdout = "";
  let stderr = "";
  const preview = previewLifecycle();
  const host = Host.layer({
    glob,
    version: "0.0.0-test",
    platform: process.platform,
    cwd: options.cwd ?? (await folder()),
    guides,
    previewPage: options.previewPage ?? "",
    previewReady: preview.previewReady,
    heartbeatMs: options.heartbeatMs,
    readStdin: async () => Buffer.from(options.stdin ?? ""),
    openUrl:
      options.openUrl ??
      (async (url) => {
        throw new Error(`The test did not expect ${url} to open.`);
      }),
    logLine: (line) => {
      stderr += `${line}\n`;
      options.logged?.(line);
    },
  });
  const app = AppLayer(
    options.env ?? {},
    jsonRequested(args),
    async (text) => {
      stdout += text;
      options.printed?.(text);
    },
    async (text) => {
      stderr += text;
      options.logged?.(text.trimEnd());
    },
  ).pipe(Layer.provideMerge(host), Layer.provideMerge(NodeServices.layer));
  const { afterWrite } = options;
  const program = main(args, options.program);
  const command = afterWrite
    ? Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        return yield* program.pipe(
          Effect.provideService(FileSystem.FileSystem, {
            ...fs,
            writeFile: (...args) =>
              fs.writeFile(...args).pipe(Effect.tap(() => Effect.promise(afterWrite))),
          }),
        );
      })
    : program;
  const code = await runInvocation(
    command.pipe(Effect.provide(app), Effect.scoped),
    options.signal,
  );
  return { code: preview.exitCode(code), stdout, stderr };
}

/** Checks both forms of a command failure, including the stream each one belongs on. */
export async function expectFailure(
  args: string[],
  error: { code: string; message: string; repair: string; diagnostic?: string },
  options: RunOptions = {},
) {
  expect(await relay(args, options)).toEqual({
    code: 2,
    stdout: "",
    stderr: `relay: ${error.message} ${error.repair}\n`,
  });
  const { stdout, ...status } = await relay([...args, "--json"], options);
  expect(status).toEqual({ code: 2, stderr: "" });
  expect(JSON.parse(stdout)).toEqual({ ok: false, error });
}
