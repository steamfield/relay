/** Builds the static example site using only an installed library archive. */
import { execFile } from 'node:child_process'
import { copyFile, mkdir, mkdtempDisposable, readFile, rename, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const site = import.meta.dirname
const examples = ['shop', 'platform', 'relay-walkthrough']

async function install(project, library) {
  for (const file of ['package.json', 'package-lock.json', 'page.mjs', 'mount.mjs', 'site.css'])
    await copyFile(join(site, file), join(project, file))

  for (const args of [['ci'], ['install', '--no-save', resolve(library)]]) {
    try {
      await run('npm', [...args, '--prefer-offline', '--ignore-scripts', '--no-audit'], { cwd: project })
    } catch (cause) {
      throw new Error(`apps/site/package.json in ${project}: npm ${args[0]} failed. ${cause.message}`, { cause })
    }
  }
}

/** Different versions would come from outside the lockfile and be missing from the library's notices. */
async function checkPins(project) {
  const dependencies = async (path) => JSON.parse(await readFile(join(project, path), 'utf8')).dependencies
  const pins = await dependencies('package.json')
  for (const [name, version] of Object.entries(await dependencies('node_modules/@steamfield/relay/package.json'))) {
    if (pins[name] === version) continue
    throw new Error(`apps/site/package.json pins ${name} ${pins[name] ?? 'nowhere'}, but the library needs ${version}. Update it and its lockfile.`)
  }
}

async function bundle(project, staging) {
  const require = createRequire(join(project, 'package.json'))
  const { build } = require('esbuild')
  const options = { absWorkingDir: project, bundle: true, minify: true, logLevel: 'silent' }
  await build({ ...options, entryPoints: ['mount.mjs'], outfile: join(staging, 'mount.js') })
  await build({
    ...options,
    stdin: {
      resolveDir: project,
      loader: 'css',
      contents: `@import '@steamfield/relay/figure.css';
        @import '@steamfield/relay/interactive.css';
        @import '@steamfield/relay/reader.css';
        @import './site.css';`,
    },
    outfile: join(staging, 'site.css'),
  })
  const notices = 'THIRD-PARTY-NOTICES.txt'
  await copyFile(join(project, 'node_modules/@steamfield/relay', notices), join(staging, notices))
}

async function writePages(project, staging) {
  const { articlePage, indexPage } = await import(pathToFileURL(join(project, 'page.mjs')))
  const links = []
  for (const name of examples) {
    const file = `Examples/${name}.md`
    try {
      const markdown = await readFile(join(site, '../..', file), 'utf8')
      const { title, html } = await articlePage(name, markdown)
      await writeFile(join(staging, name + '.html'), html)
      links.push({ name, title })
    } catch (cause) {
      throw new Error(`${file} failed to publish. ${cause.message}`, { cause })
    }
  }
  await writeFile(join(staging, 'index.html'), indexPage(links))
}

/**
 * Publishes the examples from an npm archive into a new or empty directory.
 * @throws {Error} When installation, bundling, strict publication or writing the site fails.
 */
export async function buildSite({ library, output }) {
  try {
    await mkdir(dirname(output), { recursive: true })
    await using staging = await mkdtempDisposable(resolve(output) + '-')
    {
      await using project = await mkdtempDisposable(join(tmpdir(), 'relay-site-'))
      await install(project.path, library)
      await checkPins(project.path)
      await bundle(project.path, staging.path)
      await writePages(project.path, staging.path)
    }
    await rename(staging.path, output)
  } catch (cause) {
    throw new Error(`Example site ${output} from ${library} failed. ${cause.message}`, { cause })
  }
}
