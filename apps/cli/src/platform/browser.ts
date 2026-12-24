/** Finds the browser on this computer. */

import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { posix, resolve, win32 } from "node:path";

export type Environment = Readonly<Record<string, string | undefined>>;

const onMac = ["Google Chrome", "Microsoft Edge", "Chromium"];
const onLinux = [
  "google-chrome",
  "google-chrome-stable",
  "microsoft-edge",
  "chromium",
  "chromium-browser",
];
const onWindows = [
  "Google\\Chrome\\Application\\chrome.exe",
  "Microsoft\\Edge\\Application\\msedge.exe",
  "Chromium\\Application\\chrome.exe",
];

const present = (folders: readonly (string | undefined)[]) =>
  folders.filter((folder) => folder !== undefined && folder !== "") as string[];

/** Lists every place a browser could be, the preferred browser first. */
function placesToLook(env: Environment, platform: string): string[] {
  if (platform === "darwin") {
    const folders = ["/Applications", env.HOME && posix.join(env.HOME, "Applications")];
    return onMac.flatMap((name) =>
      present(folders).map((folder) => posix.join(folder, `${name}.app/Contents/MacOS`, name)),
    );
  }
  if (platform === "win32") {
    const folders = present([env.ProgramFiles, env["ProgramFiles(x86)"], env.LocalAppData]);
    return onWindows.flatMap((name) => folders.map((folder) => win32.join(folder, name)));
  }
  const folders = present((env.PATH ?? "").split(":"));
  return onLinux.flatMap((name) => folders.map((folder) => posix.join(folder, name)));
}

async function canRun(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Returns the path of the browser to use, or the places it looked. CHROME_PATH is the only place when it's set. */
export async function findBrowser(
  env: Environment,
  platform: string,
): Promise<string | { looked: string[] }> {
  const chosen = env.CHROME_PATH?.trim();
  // Made absolute, because starting a bare name would look for it on PATH instead.
  const places = chosen ? [resolve(chosen)] : placesToLook(env, platform);
  for (const place of places) if (await canRun(place)) return place;
  if (chosen || platform === "darwin" || platform === "win32") return { looked: places };
  return { looked: onLinux.map((name) => `${name} on PATH`) };
}
