/** Runs one tool call and turns what it returns or throws into an MCP result. */

import type { CallToolResult } from "@modelcontextprotocol/server";
import type { Diagnostic, Result } from "@steamfield/relay";

/** One line of the log. It never holds the document. */
export interface CallRecord {
  tool: string;
  ms: number;
  outcome: "ok" | "refused" | "failed";
}
/** What a tool returns, including a report when a document prevents drawing. */
export interface Answer {
  isError?: true;
  text: string;
  /** Follows an edited document in a second text block. */
  report?: string;
  structured?: object;
  /** A PNG. */
  image?: Uint8Array;
}

/** Something that can't be done as asked. The model sees the message and can try again. */
export class Refused extends Error {}

const refusal = ({ message, repair }: Diagnostic) => new Refused(`${message} ${repair}`);

/** Returns what a library function made. @throws {Refused} With the library's message and repair. */
export function accepted<A>(result: Result<A>): A {
  if (result.ok) return result.value;
  const [first] = result.diagnostics;
  throw first ? refusal(first) : new Error("The library refused this without saying why.");
}

function contentOf({ text, report, image }: Answer): CallToolResult["content"] {
  const words = { type: "text", text } as const;
  if (report) return [words, { type: "text", text: report }];
  if (!image) return [words];
  const data = Buffer.from(image).toString("base64");
  return [{ type: "image", data, mimeType: "image/png" }, words];
}

/** Records the outcome and serializes a tool reply for the client. */
export async function runTool(
  log: (record: CallRecord) => void,
  tool: string,
  call: () => Promise<Answer>,
): Promise<CallToolResult> {
  const started = performance.now();
  const record = (outcome: CallRecord["outcome"]) =>
    log({ tool, ms: Math.round(performance.now() - started), outcome });
  try {
    const answer = await call();
    record(answer.isError ? "refused" : "ok");
    return {
      ...(answer.isError && { isError: true }),
      content: contentOf(answer),
      ...(answer.structured && { structuredContent: { ...answer.structured } }),
    };
  } catch (error) {
    const refused = error instanceof Refused;
    record(refused ? "refused" : "failed");
    const reason = error instanceof Error ? error.message : String(error);
    const text = refused ? reason : `Relay hit a bug. ${reason}`;
    return { content: [{ type: "text", text }], isError: true };
  }
}
