/**
 * Bundles the command into ../../dist/cli/, with the guides it prints beside it. The library stays
 * outside the bundle, because the command ships inside the same package. Writes the bundled files to
 * ../../.qa/cli-inputs.json, so packing knows whose licenses to include.
 */
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

import { buildLocalPage } from "../../scripts/web/local.mjs";

const project = resolve(import.meta.dirname, "../..");
const output = join(project, "dist/cli");
// esbuild is the library's own build dependency, so there is one version of it.
const { build } = createRequire(join(project, "package.json"))("esbuild");
const { version } = JSON.parse(await readFile(join(project, "package.json"), "utf8"));

await rm(output, { recursive: true, force: true });
await mkdir(join(output, "guide"), { recursive: true });
const { metafile } = await build({
  absWorkingDir: project,
  entryPoints: { relay: "apps/cli/src/bin.ts" },
  outdir: "dist/cli",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  minify: true,
  splitting: true,
  metafile: true,
  legalComments: "none",
  banner: { js: "#!/usr/bin/env node" },
  define: { RELAY_VERSION: JSON.stringify(version) },
  external: ["@steamfield/relay", "@steamfield/relay/*"],
});
for (const guide of ["author-guide.md", "large-systems.md"])
  await copyFile(join(project, "docs", guide), join(output, "guide", guide));
await mkdir(join(project, ".qa"), { recursive: true });
const preview = await buildLocalPage({ output: join(project, "dist/preview") });
const inputs = new Set([...Object.keys(metafile.inputs), ...preview]);
await writeFile(
  join(project, ".qa/cli-inputs.json"),
  `${JSON.stringify([...inputs].sort(), null, 2)}\n`,
);
