/** Bundles the styles and scripts each tool needs, under names that do not identify it. */
import { copyFile, mkdir, mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { writePlayerKit } from './cinegram.mjs'

const client = join(import.meta.dirname, '../client')

/** Files each tool's page loads, in order. */
export const assets = {
  relay: { styles: ['assets/figure.css'], scripts: ['assets/figure.js'] },
  mermaid: { styles: [], scripts: [] },
  cinegram: {
    styles: ['assets/player.css'],
    scripts: ['assets/drawing.js', 'assets/player.js', 'assets/start.js'],
  },
}

const bundle = (options) =>
  build({ absWorkingDir: client, bundle: true, minify: true, legalComments: 'none', logLevel: 'silent', ...options })

/**
 * Writes every shared asset into a new directory.
 * @throws {Error} When a bundle or Cinegram's player kit cannot be written.
 */
export async function writeAssets(cinegram, directory) {
  await mkdir(directory)
  await copyFile(join(client, 'page.css'), join(directory, 'page.css'))
  await bundle({
    stdin: {
      contents: "@import 'relay-diagrams/figure.css'; @import 'relay-diagrams/interactive.css';",
      loader: 'css',
      resolveDir: client,
    },
    outfile: join(directory, 'figure.css'),
  })
  await bundle({ entryPoints: ['figure.mjs'], outfile: join(directory, 'figure.js') })
  await bundle({ entryPoints: ['player.mjs'], outfile: join(directory, 'start.js') })

  await using kit = await mkdtempDisposable(join(tmpdir(), 'recovery-kit-'))
  await writePlayerKit(cinegram, kit.path)
  await bundle({ entryPoints: [join(kit.path, 'runtime.css')], outfile: join(directory, 'player.css') })
  // The runtime is a classic script, so it is minified without being wrapped as a module.
  await bundle({ entryPoints: [join(kit.path, 'runtime.js')], bundle: false, outfile: join(directory, 'player.js') })
  await copyFile(join(kit.path, 'mermaid.min.js'), join(directory, 'drawing.js'))
}
