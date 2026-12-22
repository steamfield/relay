/**
 * The `test` every spec uses. It fails a page that throws, or logs an error or a warning, whatever
 * else it checks. GSAP reports a tween it can't play as a warning.
 */
import { test as base, expect } from "@playwright/test";

/** Chrome's own notice after a reload, when the font comes from its memory instead of the preload. */
const FONT_FROM_MEMORY = /was preloaded using link preload but not used/;

export const test = base.extend<{ cleanConsole: undefined }>({
  cleanConsole: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        const isProblem = ["error", "warning"].includes(message.type());
        if (isProblem && !FONT_FROM_MEMORY.test(message.text())) problems.push(message.text());
      });
      await use(undefined);
      expect(problems, "problems in the browser console").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
