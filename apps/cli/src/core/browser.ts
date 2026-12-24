/** The browser that takes pictures, and what to tell someone when there isn't one. */

import { findBrowser } from "../platform/browser";
import type { CaptureError } from "../platform/chrome";

type Problem = { message: string; repair: string };

export async function browserHere(
  env: Parameters<typeof findBrowser>[0],
  platform: string,
): Promise<string | Problem> {
  const found = await findBrowser(env, platform);
  if (typeof found === "string") return found;
  return {
    message: `Relay found no browser to take pictures with. It looked for ${found.looked.join(", ")}.`,
    repair: "Install Chrome or Edge, or set CHROME_PATH to where one is.",
  };
}

/** Says where the browser stopped. A sandbox is the usual reason. */
export const browserStopped = ({ view, reason }: CaptureError) =>
  `The browser ${reason === "timeout" ? "stopped answering" : "quit"} at ${view.replace(/\.png$/, "")}`;
