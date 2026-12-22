import { fileURLToPath } from "node:url";
import react from "@astrojs/react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { relayTheme } from "./src/styles/relay-theme.ts";

const repo = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  output: "static",
  trailingSlash: "always",
  build: { format: "directory" },
  cacheDir: "./.astro-cache",
  integrations: [react()],
  vite: {
    cacheDir: "./.vite-cache",
    plugins: [relayTheme(), tailwind()],
    // The library is linked from the repository root, outside this app.
    server: { fs: { allow: [repo] } },
  },
});
