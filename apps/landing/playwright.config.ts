import { availableParallelism } from "node:os";
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT_E2E ?? 4390);
const baseURL = `http://127.0.0.1:${port}`;
// rr says how many runs may share this machine.
const cores = availableParallelism() / Number(process.env.RR_SLOTS ?? 1);

export default defineConfig({
  testDir: "./e2e",
  // Playwright empties this folder when it starts, so runs side by side each need their own.
  outputDir: `./test-results/${port}`,
  forbidOnly: Boolean(process.env.CI),
  // Playback runs on the real clock, and each worker's browser needs more than one core to keep up with it.
  workers: Math.max(2, Math.floor((cores * 2) / 3)),
  fullyParallel: true,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1440, height: 900 } } },
    {
      name: "phone",
      // `@desktop` marks behavior that touch and a narrow screen can't change.
      grepInvert: /@desktop/,
      use: { ...devices["Pixel 7"], browserName: "chromium" },
    },
  ],
  webServer: {
    // Cloudflare's own runtime, so a page a header breaks fails here too.
    command: `npx wrangler dev --ip 127.0.0.1 --port ${port} --inspector-port 0`,
    env: { WRANGLER_SEND_METRICS: "false" },
    // Its own message, because another run's server could answer on the address first.
    wait: { stdout: new RegExp(`Ready on ${baseURL}`) },
    reuseExistingServer: false,
  },
});
