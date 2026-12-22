/**
 * The `test` every spec uses. It fails a page that throws, or logs an error or a warning, whatever
 * else it checks. GSAP reports a tween it can't play as a warning.
 */
import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ cleanConsole: undefined }>({
  cleanConsole: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        if (["error", "warning"].includes(message.type())) problems.push(message.text());
      });
      await use(undefined);
      expect(problems, "problems in the browser console").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
