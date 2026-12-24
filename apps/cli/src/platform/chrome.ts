/** Finds the browser on this computer and takes pictures with it. Plain promises, no Effect. */

/** One picture to take: a page and the size of the drawing on it. */
export interface Shot {
  name: string;
  html: string;
  width: number;
  height: number;
}
export interface CaptureOptions {
  /** The limit for each picture. 30 seconds by default. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** The browser stopped before every picture was taken. */
export class CaptureError extends Error {
  readonly view: string;
  readonly saved: number;
  readonly reason: "exited" | "timeout" | "protocol";
  constructor(view: string, saved: number, reason: CaptureError["reason"], options?: ErrorOptions) {
    super(`The browser stopped at ${view}: ${reason}.`, options);
    this.view = view;
    this.saved = saved;
    this.reason = reason;
  }
}

/** Returns the path of the browser to use, or the places it looked. */
export async function findBrowser(
  _env: Readonly<Record<string, string | undefined>>,
  _platform: string,
): Promise<string | { looked: string[] }> {
  throw new Error("Not implemented.");
}

/** Takes each picture in turn and hands it over as a PNG. Leaves no process or folder behind. */
export async function capture(
  _browser: string,
  _shots: Shot[],
  _onShot: (name: string, png: Uint8Array) => Promise<void>,
  _options: CaptureOptions = {},
): Promise<void> {
  throw new Error("Not implemented.");
}
