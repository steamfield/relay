import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT_E2E ?? 4390);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: Boolean(process.env.CI),
  // Playback runs on the real clock, so parallel demos on one machine starve each other.
  workers: 2,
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
    command: `npx astro preview --host 127.0.0.1 --port ${port} --ignore-lock`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
