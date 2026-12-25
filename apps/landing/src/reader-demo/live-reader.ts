/** Relay's Markdown reader, loaded the first time it has something to show. */
import type { Reader } from "@steamfield/relay/reader";
import { type Outcome, outcomeOf } from "./outcome";
import { readerSettings } from "./settings";

/** The reader as the demo uses it. */
export type LiveReader = {
  /** Shows a document in place of the last one. Code that didn't load stays missing. */
  show: (markdown: string) => Promise<Outcome>;
  /** Stops playback and the listeners, and empties the container. */
  close: () => void;
};

/**
 * Prepares a reader in `container`.
 *
 * @param beforeMounting Runs once the code is here. The reader mounts when it resolves.
 */
export function createLiveReader(
  container: HTMLElement,
  beforeMounting: () => Promise<void>,
): LiveReader {
  let opening: Promise<Reader> | undefined;
  let reader: Reader | undefined;

  async function open(): Promise<Reader> {
    const { mountReader } = await import("@steamfield/relay/reader");
    await beforeMounting();
    // No worker: Vite bundles Relay's with packages meant for a page, and those need a `document`.
    const mounted = mountReader(container, { ...readerSettings, instanceId: "reader-live" });
    if (!mounted.ok)
      throw new Error("The reader refused its container.", { cause: mounted.diagnostics });
    reader = mounted.value;
    return reader;
  }

  return {
    async show(markdown) {
      try {
        opening ??= open();
        const current = await opening;
        return outcomeOf(await current.update(markdown));
      } catch (cause) {
        return { kind: "unloaded", cause };
      }
    },
    close: () => reader?.destroy(),
  };
}
