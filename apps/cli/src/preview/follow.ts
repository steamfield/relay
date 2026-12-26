/** Reports changes on disk and reconnects after a folder disappears. */
import { dirname, resolve } from "node:path";
import { watchFolder } from "../platform/preview";
import type { Change } from "./protocol";
import type { Entry } from "./selection";

const unavailable = (name: string) => ({
  message: `Relay could not read ${name} at its original location.`,
  repair: "Check the path, permissions and UTF-8 encoding, or restore the file.",
});

function observe(
  check: (entry: Entry) => Promise<{ revision: string }>,
  send: (change: Change) => void,
  schedule: (entry: Entry, delay: number) => void,
  reattach: (entry: Entry) => void,
) {
  const missing = new Map<Entry, number>();
  return async function inspect(entry: Entry) {
    try {
      let { revision } = await check(entry);
      if (missing.has(entry)) {
        reattach(entry);
        // A save may have landed between the successful read and the new watch.
        revision = (await check(entry)).revision;
        missing.delete(entry);
      }
      if (entry.revision !== revision) send({ id: entry.id, revision });
      entry.revision = revision;
    } catch {
      const deadline = missing.get(entry) ?? performance.now() + 500;
      const remaining = deadline - performance.now();
      if (remaining > 0) {
        missing.set(entry, deadline);
        schedule(entry, Math.ceil(remaining));
      } else {
        schedule(entry, 1000);
        if (entry.revision === undefined) return;
        entry.revision = undefined;
        send({ id: entry.id, unavailable: unavailable(entry.name) });
      }
    }
  };
}

function directories(
  entries: Entry[],
  schedule: (entry: Entry, delay: number) => void,
  fail: (error: Error) => void,
) {
  const watchers = new Map<string, ReturnType<typeof watchFolder>>();
  function attach(entry: Entry, replace = false) {
    for (const folder of new Set([dirname(entry.target), dirname(entry.path)])) {
      const old = watchers.get(folder);
      if (old && !replace) continue;
      const watcher = watchFolder(folder, (_event, name) => {
        for (const item of entries)
          if (!name || [item.target, item.path].includes(resolve(folder, name))) schedule(item, 40);
      });
      watcher.on("error", fail);
      watchers.set(folder, watcher);
      old?.close();
    }
  }
  return {
    attach,
    close: () => {
      for (const watcher of watchers.values()) watcher.close();
    },
  };
}

/** Watches each distinct folder until the server closes. */
export function follow(
  entries: Entry[],
  check: (entry: Entry) => Promise<{ revision: string }>,
  send: (change: Change) => void,
  fail: (error: Error) => void,
) {
  const timers = new Map<Entry, NodeJS.Timeout>();
  const inspect = observe(check, send, schedule, reattach);
  const watchers = directories(entries, schedule, fail);
  let stopped = false;
  function schedule(entry: Entry, delay: number) {
    if (stopped) return;
    clearTimeout(timers.get(entry));
    timers.set(
      entry,
      setTimeout(() => void inspect(entry), delay),
    );
  }
  function stop() {
    stopped = true;
    watchers.close();
    for (const timer of timers.values()) clearTimeout(timer);
  }
  function reattach(entry: Entry) {
    if (stopped) return;
    watchers.attach(entry, true);
  }
  try {
    for (const entry of entries) {
      watchers.attach(entry);
      schedule(entry, 40);
    }
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
