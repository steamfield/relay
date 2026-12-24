/** Opens an address in the default browser. */

import { spawn } from "node:child_process";

/** The program that opens an address, and what comes before the address. There is no shell. */
function program(platform: string): [string, ...string[]] {
  if (platform === "darwin") return ["open"];
  if (platform === "win32") return ["rundll32", "url.dll,FileProtocolHandler"];
  return ["xdg-open"];
}

/** @throws {Error} When the program is missing or says it failed. */
export function openUrl(url: string): Promise<void> {
  const [command, ...before] = program(process.platform);
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...before, url], { stdio: "ignore" });
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}.`)),
    );
  });
}
