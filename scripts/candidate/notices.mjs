/** Collects license texts for third-party code that ships in an artifact. */
import { readFile, readdir, stat } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'

function bundledPackage(project, input) {
  const parts = relative(project, resolve(project, input)).split(sep)
  if (parts[0] === '..') throw new Error(`Bundle input ${input} lies outside the project.`)
  const start = parts.lastIndexOf('node_modules') + 1
  if (!start) return
  const end = start + (parts[start]?.startsWith('@') ? 2 : 1)
  if (parts.length < end) throw new Error(`Bundle input ${input} has no package name.`)
  return join(project, ...parts.slice(0, end))
}

async function readManifest(directory) {
  const file = join(directory, 'package.json')
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (cause) {
    throw new Error(`Cannot read ${file}. ${cause.message}`, { cause })
  }
}

async function installedPackage(project, directory, name) {
  if (!/^(?:@[^/]+\/)?[^/]+$/.test(name) || ['.', '..'].includes(basename(name))) {
    throw new Error(`Invalid dependency name "${name}" in ${directory}/package.json.`)
  }
  // Look for nested installs before hoisted ones, even when package exports hide package.json.
  for (let parent = directory; ; parent = dirname(parent)) {
    if (basename(parent) === 'node_modules' && parent !== project) continue
    const candidate = join(parent, 'node_modules', name)
    try {
      await stat(candidate)
      return candidate
    } catch (cause) {
      if (cause.code === 'ENOENT' && parent !== project) continue
      throw new Error(`Cannot locate dependency ${name} of ${directory}. ${cause.message}`, { cause })
    }
  }
}

async function libraryPackages(project) {
  const packages = new Map()
  const pending = new Set([project])
  for (const directory of pending) {
    const manifest = await readManifest(directory)
    if (directory !== project) packages.set(directory, manifest)
    for (const name of Object.keys(manifest.dependencies ?? {})) {
      pending.add(await installedPackage(project, directory, name))
    }
  }
  return packages
}

async function notice(directory, { name, version }) {
  const files = (await readdir(directory)).filter((file) => /^(licen[cs]e|copying)([.-]|$)/i.test(file))
  const texts = []
  for (const file of files.sort()) {
    const text = await readFile(join(directory, file), 'utf8')
    if (text.trim()) texts.push(text.trimEnd())
  }
  if (!texts.length) throw new Error(`${name} ${version} has no license text in ${directory}.`)
  return [`${name} ${version}`, ...texts].join('\n\n')
}

/**
 * Returns Relay's own license, then notices for bundled packages and the library's installed dependency tree.
 *
 * @param inputs - esbuild metafile paths relative to the project. Pass [] when nothing is bundled.
 * @throws {Error} When a dependency or license cannot be read or an input leaves the project.
 */
export async function collectNotices(project, inputs) {
  try {
    project = resolve(project)
    const bundled = new Set(inputs.map((input) => bundledPackage(project, input)))
    const packages = await libraryPackages(project)
    for (const directory of bundled) {
      if (directory && !packages.has(directory)) packages.set(directory, await readManifest(directory))
    }
    const sections = new Set()
    for (const [directory, manifest] of packages) sections.add(await notice(directory, manifest))
    const license = (await readFile(join(project, 'LICENSE'), 'utf8')).trim()
    const others = 'The software below comes with Relay, under its own licenses.'
    return ['Relay is available under this license:', license, others, ...[...sections].sort()].join('\n\n') + '\n'
  } catch (cause) {
    throw new Error(`Cannot write THIRD-PARTY-NOTICES.txt. ${cause.message}`, { cause })
  }
}
