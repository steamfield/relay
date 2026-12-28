/** Builds the static app, embedded reader and worker bundles. */
import { build } from 'esbuild'
import { cp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const project = resolve(import.meta.dirname, '../..')

async function writeEmbed(output, examples) {
  // The candidate runner imports this module before compiling the library.
  const { renderMarkdown } = await import('@steamfield/relay/reader')
  const html = await renderMarkdown(examples.shop, { instanceId: 'embedded' })
  if (!html.ok) throw new Error('Cannot render embed.html. ' + html.diagnostics[0].message)
  await writeFile(
    join(output, 'embed.html'),
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relay · Shop</title>
<link rel="stylesheet" href="./reader.css"><style>body{max-width:920px;margin:4vw auto;padding:0 16px;color-scheme:light dark;color:CanvasText;background:Canvas}</style>
<main>${html.value.html}</main><p role="status"></p><script type="module" src="./embed.js"></script></html>`,
  )
}

function appOptions(examples) {
  return {
    entryPoints: { app: 'apps/web/app.mjs' },
    splitting: true,
    loader: { '.md': 'text' },
    plugins: [
      {
        name: 'inline-examples',
        setup(b) {
          b.onLoad({ filter: /scripts\/demo\/examples\.mjs$/ }, () => ({
            contents: 'export const examples=' + JSON.stringify(examples),
          }))
        },
      },
    ],
  }
}

async function bundleWeb(outdir, examples) {
  const shared = {
    absWorkingDir: project, outdir, bundle: true, format: 'esm', minify: true,
    target: 'es2023', legalComments: 'eof', metafile: true,
  }
  const inputs = new Set()
  for (const options of [
    { entryPoints: ['scripts/web/embed.mjs'] },
    { entryPoints: { reader: 'src/reader/styles.css' } },
    {
      entryPoints: { worker: '@steamfield/relay/reader-worker' },
      splitting: true,
      conditions: ['worker'],
      chunkNames: 'worker-[name]-[hash]',
    },
    appOptions(examples),
  ]) {
    const { metafile } = await build({ ...shared, ...options })
    for (const input of Object.keys(metafile.inputs)) inputs.add(input)
  }
  return [...inputs].sort()
}

/**
 * Replaces the web output directory and returns project-relative bundle inputs.
 *
 * @throws {Error} When the output cannot be replaced, bundling fails or the embed cannot render.
 */
export async function buildWeb({ output }) {
  try {
    await rm(output, { recursive: true, force: true })
    await mkdir(output, { recursive: true })
    const { examples } = await import('../demo/examples.mjs')
    const inputs = await bundleWeb(resolve(output), examples)
    await writeEmbed(output, examples)
    const css = await readFile(join(output, 'app.css'), 'utf8')
    const reader = await readFile(join(output, 'reader.css'), 'utf8')
    await writeFile(join(output, 'app.css'), reader + '\n' + css)
    await copyFile(join(project, 'apps/web/index.html'), join(output, 'index.html'))
    // Playground asks for a font's stylesheet when a theme needs it. The licenses go with the fonts.
    await cp(join(project, 'src/fonts'), output, { recursive: true, filter: (path) => !path.endsWith('.md') })
    return { inputs }
  } catch (cause) {
    throw new Error(`Cannot build web app in ${output}. ${cause.message}`, { cause })
  }
}

if (import.meta.main) {
  const output = '.qa/web'
  await buildWeb({ output })
  console.log('Static app ready in', output)
}
