/** Ships the playground with the page, so its links work wherever the build is hosted. */
import { cp, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const built = fileURLToPath(new URL("../../../.qa/web", import.meta.url));
const target = fileURLToPath(new URL("../dist/playground", import.meta.url));

try {
  await stat(`${built}/index.html`);
} catch (cause) {
  throw new Error("The playground isn't built. Run `npm run build:web` in the repository root.", {
    cause,
  });
}
await cp(built, target, { recursive: true });
