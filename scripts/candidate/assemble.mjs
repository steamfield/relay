/** Builds every artifact from one clean export and replaces the previous candidate only on success. */
import { execFileSync } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { artifactKinds, buildManifest, serialize, verifyManifest } from './manifest.mjs'
import { exportSource } from './source.mjs'

/** The site installs the packed library, and packing needs the `dist/` and command that the web step builds. */
const stepOrder = ['web', 'library', 'site', 'extension', 'guides']

/**
 * Runs the steps in order and returns the manifest written to `output`.
 *
 * @throws When `output` holds something other than a candidate, or the export, a step or the final
 * verification fails. The previous candidate stays in place.
 */
export async function assemble({ project, output, allowDirty, steps, inputs }) {
  const destination = resolve(output)
  const hasPrevious = await checkReplaceable(destination)
  const source = await exportSource({ project, allowDirty })
  try {
    await mkdir(dirname(destination), { recursive: true })
    // Next to the destination, because a rename only works within one disk.
    const workspace = await mkdtemp(`${destination}-building-`)
    try {
      const built = join(workspace, 'candidate')
      await mkdir(built)
      const manifest = await buildCandidate({ source, directory: built, steps, inputs })
      await putInPlace({ built, destination, retired: hasPrevious && join(workspace, 'previous') })
      return manifest
    } finally {
      await rm(workspace, { recursive: true, force: true })
    }
  } finally {
    await source.close()
  }
}

/** Returns whether something is there to replace. Only an intact candidate or an empty directory may be deleted. */
async function checkReplaceable(destination) {
  let names
  try {
    names = await readdir(destination)
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw new Error(`Cannot write the candidate to ${destination}: ${error.message}`, { cause: error })
  }
  if (!names.length) return true
  try {
    await verifyManifest(destination)
  } catch (error) {
    throw new Error(
      `Cannot replace ${destination}: it has files but is not a candidate this build can delete safely. ` +
        `Move or delete it yourself. ${error.message}`,
      { cause: error },
    )
  }
  return true
}

async function buildCandidate({ source, directory, steps, inputs }) {
  const project = source.directory
  const tools = await readTools(project)
  const artifacts = []
  for (const name of stepOrder) artifacts.push(...(await runStep(name, steps[name], { project, output: directory })))
  const manifest = await buildManifest({ project, directory, source, tools, artifacts, inputs })
  await writeFile(join(directory, 'manifest.json'), serialize(manifest))
  const verified = await verifyManifest(directory)
  for (const kind of artifactKinds) {
    if (!artifacts.some((artifact) => artifact.kind === kind)) throw new Error(`The steps produced no ${kind} artifact.`)
  }
  return verified
}

async function runStep(name, step, { project, output }) {
  const staging = await mkdtemp(join(tmpdir(), 'relay-staging-'))
  try {
    const artifacts = await step({ project, output, staging })
    for (const { file } of artifacts) await checkWritten(output, file)
    return artifacts
  } catch (error) {
    throw new Error(`Step ${name} failed: ${error.message}`, { cause: error })
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

async function checkWritten(output, file) {
  try {
    await lstat(join(output, file))
  } catch (error) {
    throw new Error(`it reported ${file} but did not write it.`, { cause: error })
  }
}

async function readTools(project) {
  const playwright = 'node_modules/playwright-core'
  const { browsers } = await readJson(project, `${playwright}/browsers.json`)
  const browserVersion = (name) => {
    const browser = browsers.find((entry) => entry.name === name)
    if (!browser?.browserVersion) throw new Error(`${playwright}/browsers.json has no version for ${name}.`)
    return browser.browserVersion
  }
  return {
    node: process.version,
    npm: execFileSync('npm', ['--version'], { cwd: project, encoding: 'utf8' }).trim(),
    playwright: (await readJson(project, `${playwright}/package.json`)).version,
    chromium: browserVersion('chromium'),
    webkit: browserVersion('webkit'),
    vscode: (await readJson(project, 'apps/vscode/package.json')).engines.vscode,
  }
}

async function readJson(project, name) {
  try {
    return JSON.parse(await readFile(join(project, name), 'utf8'))
  } catch (error) {
    throw new Error(`Cannot read ${name} for the tool versions: ${error.message}`, { cause: error })
  }
}

async function putInPlace({ built, destination, retired }) {
  if (retired) await rename(destination, retired)
  try {
    await rename(built, destination)
  } catch (error) {
    if (retired) await rename(retired, destination)
    throw new Error(`Cannot move the candidate to ${destination}: ${error.message}`, { cause: error })
  }
}
