/** Bundle the local editor and its worker together so they can share the compiler. */
import { build } from 'esbuild'
import { copyFile, cp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const project = resolve(import.meta.dirname, '../..')

/**
 * Replace the preview assets and return the project-relative inputs for license collection.
 * @throws {Error} When the output cannot be replaced or the bundle cannot be built.
 */
export async function buildLocalPage({ output }) {
  await rm(output, { recursive: true, force: true })
  const { metafile } = await build({
    absWorkingDir: project,
    outdir: resolve(output),
    entryPoints: { app: 'apps/web/preview/app.mjs', worker: '@steamfield/relay/reader-worker' },
    bundle: true,
    splitting: true,
    conditions: ['worker'],
    format: 'esm',
    target: 'es2023',
    minify: true,
    legalComments: 'none',
    metafile: true,
  })
  await copyFile(join(project, 'apps/web/preview/index.html'), join(output, 'index.html'))
  // Playground asks for a font's stylesheet when a theme needs it. The licenses go with the fonts.
  await cp(join(project, 'src/fonts'), output, { recursive: true, filter: (path) => !path.endsWith('.md') })
  return Object.keys(metafile.inputs)
}
