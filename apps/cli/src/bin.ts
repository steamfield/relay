/** Connects the command to this process: its arguments, streams, signals and exit code. */

import { join } from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, Layer } from "effect";
import { jsonRequested, main } from "./main";
import { openUrl } from "./platform/opener";
import { AppLayer, runInvocation } from "./runtime";
import { Host } from "./services/host";
import type { Writer } from "./services/output";

/** build.mjs writes the package's version here. */
declare const RELAY_VERSION: string;

const writer =
  (stream: NodeJS.WriteStream): Writer =>
  (text) =>
    new Promise((resolve, reject) => {
      stream.write(text, (error) => (error ? reject(error) : resolve()));
    });

async function readStdin(): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks);
}

// The write callback reports these. Without a listener they'd stop the process as well.
process.stdout.on("error", () => {});
process.stderr.on("error", () => {});

const args = process.argv.slice(2);
const host = Host.layer({
  version: RELAY_VERSION,
  platform: process.platform,
  cwd: process.cwd(),
  guides: join(import.meta.dirname, "guide"),
  readStdin,
  openUrl,
  logLine: (text) => process.stderr.write(`${text}\n`),
});
const app = AppLayer(
  process.env,
  jsonRequested(args),
  writer(process.stdout),
  writer(process.stderr),
).pipe(Layer.provideMerge(host), Layer.provideMerge(NodeServices.layer));

const controller = new AbortController();
const interrupt = () => controller.abort();
process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);
// Exits here because a diagram that's still being drawn would keep an interrupted process alive.
process.exit(
  await runInvocation(main(args).pipe(Effect.provide(app), Effect.scoped), controller.signal),
);
