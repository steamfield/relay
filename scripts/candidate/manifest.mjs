/** Describes a candidate directory by content and checks a directory against its description. */
import { createHash } from 'node:crypto'
import { lstat, readFile, readdir } from 'node:fs/promises'
import { join, posix } from 'node:path'

const manifestName = 'manifest.json'
const schema = 1
const candidateIdLength = 12
/** Every candidate holds at least one artifact of each kind. */
export const artifactKinds = ['library', 'web', 'site', 'extension', 'guide']
const manifestKeys = ['schema', 'candidate', 'source', 'tools', 'artifacts', 'inputs']
const sourceKeys = ['revision', 'dirty', 'lockfile']
const toolKeys = ['node', 'npm', 'playwright', 'chromium', 'webkit', 'vscode']
const artifactKeys = ['file', 'kind', 'bytes', 'sha256']
const inputKeys = ['file', 'sha256']

/**
 * Hashes the artifacts in `directory` and the `inputs` under `project` into a manifest.
 * Directories in `inputs` are walked. The caller writes the returned value with `serialize`.
 *
 * @throws When an artifact name or kind is not allowed, or an artifact or input cannot be read.
 */
export async function buildManifest({ project, directory, source, tools, artifacts, inputs }) {
  const manifest = {
    schema,
    candidate: '',
    source: pick(source, sourceKeys),
    tools: pick(tools, toolKeys),
    artifacts: await Promise.all(artifacts.map((artifact) => describeArtifact(directory, artifact))),
    inputs: await describeInputs(project, inputs),
  }
  manifest.artifacts.sort(byFile)
  return { ...manifest, candidate: candidateId(manifest) }
}

/** The exact text of `manifest.json`: two-space JSON with a final newline. */
export function serialize(manifest) {
  return JSON.stringify(manifest, null, 2) + '\n'
}

/**
 * Reads `manifest.json` in a candidate directory and checks every file against it.
 *
 * @throws When the manifest is unreadable, malformed or edited, or a file is missing, extra or changed.
 */
export async function verifyManifest(directory) {
  const manifest = await readManifest(directory)
  await checkFileNames(directory, manifest)
  for (const artifact of manifest.artifacts) await checkContent(directory, artifact)
  return manifest
}

const sha256 = (content) => createHash('sha256').update(content).digest('hex')
const pick = (value, keys) => Object.fromEntries(keys.map((key) => [key, value[key]]))
/** Compares by code unit, so the order does not depend on the machine's language. */
const byFile = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
const candidateId = (manifest) => sha256(serialize({ ...manifest, candidate: '' })).slice(0, candidateIdLength)

async function describeArtifact(directory, { file, kind }) {
  checkArtifactName(file, kind)
  const content = await readNamed(join(directory, file), `artifact ${file}`)
  return { file, kind, bytes: content.length, sha256: sha256(content) }
}

async function describeInputs(project, inputs) {
  const listed = await Promise.all(inputs.map((input) => listInputFiles(project, input)))
  const files = [...new Set(listed.flat())]
  const described = await Promise.all(
    files.map(async (file) => ({ file, sha256: sha256(await readNamed(join(project, file), `input ${file}`)) })),
  )
  return described.sort(byFile)
}

async function listInputFiles(project, input) {
  const path = join(project, input)
  const entry = await lstat(path).catch((error) => {
    throw new Error(`Cannot read the input ${input}: ${error.message}`, { cause: error })
  })
  if (entry.isFile()) return [input]
  if (!entry.isDirectory()) throw new Error(`Cannot hash the input ${input}: only regular files are allowed.`)
  const names = await readdir(path)
  return (await Promise.all(names.map((name) => listInputFiles(project, posix.join(input, name))))).flat()
}

async function readNamed(path, description) {
  try {
    return await readFile(path)
  } catch (error) {
    throw new Error(`Cannot read the ${description}: ${error.message}`, { cause: error })
  }
}

/** The one reader behind verifying, opening and freezing. Structure comes before the ID so a bad path is named. */
async function readManifest(directory) {
  const path = join(directory, manifestName)
  const text = (await readNamed(path, 'manifest')).toString('utf8')
  try {
    const manifest = JSON.parse(text)
    checkStructure(manifest)
    if (text !== serialize(manifest)) throw new Error('its text is not two-space JSON with a final newline.')
    const expected = candidateId(manifest)
    if (manifest.candidate !== expected) {
      throw new Error(`it was edited: its content has the ID ${expected}, but it says ${manifest.candidate}.`)
    }
    return manifest
  } catch (error) {
    throw new Error(`Invalid manifest ${path}: ${error.message}`, { cause: error })
  }
}

function checkStructure(manifest) {
  if (manifest?.schema !== undefined && manifest.schema !== schema) {
    throw new Error(`unknown schema ${JSON.stringify(manifest.schema)}; this version reads schema ${schema}.`)
  }
  checkKeys(manifest, manifestKeys, 'the manifest')
  checkSource(manifest.source)
  checkKeys(manifest.tools, toolKeys, 'tools')
  for (const key of toolKeys) check(isText(manifest.tools[key]), `tools.${key} must be a version.`)
  checkFileList(manifest.artifacts, 'artifacts', checkArtifact)
  checkFileList(manifest.inputs, 'inputs', checkInput)
}

function checkSource(source) {
  checkKeys(source, sourceKeys, 'source')
  check(/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(source.revision), 'source.revision must be a full commit hash.')
  check(typeof source.dirty === 'boolean', 'source.dirty must be true or false.')
  check(isSha256(source.lockfile), 'source.lockfile must be a sha256.')
}

function checkFileList(entries, name, checkEntry) {
  check(Array.isArray(entries), `${name} must be a list.`)
  entries.forEach((entry, index) => {
    checkEntry(entry, `${name}[${index}]`)
    const previous = entries[index - 1]
    check(!previous || previous.file < entry.file, `${name} must be sorted without repeats; check ${entry.file}.`)
  })
}

function checkArtifact(artifact, where) {
  checkKeys(artifact, artifactKeys, where)
  checkArtifactName(artifact.file, artifact.kind)
  check(Number.isSafeInteger(artifact.bytes) && artifact.bytes >= 0, `the size of ${artifact.file} must be a byte count.`)
  check(isSha256(artifact.sha256), `the hash of ${artifact.file} must be a sha256.`)
}

function checkInput(input, where) {
  checkKeys(input, inputKeys, where)
  const safe = isText(input.file) && !input.file.includes('\\') && input.file.split('/').every(isPathSegment)
  check(safe, `the input ${JSON.stringify(input.file)} must be a path inside the project.`)
  check(isSha256(input.sha256), `the hash of ${input.file} must be a sha256.`)
}

function checkArtifactName(file, kind) {
  const plain = isText(file) && isPathSegment(file) && !/[/\\]/.test(file)
  check(plain, `the artifact ${JSON.stringify(file)} must be a file name without a path.`)
  check(file !== manifestName, `an artifact cannot be named ${manifestName}.`)
  check(artifactKinds.includes(kind), `the kind of ${file} is ${JSON.stringify(kind)}; use ${artifactKinds.join(', ')}.`)
}

/** Key order is part of the saved format, because the candidate ID is computed from the text. */
function checkKeys(value, keys, where) {
  const actual = value && typeof value === 'object' ? Object.keys(value) : []
  check(actual.join() === keys.join(), `${where} must have exactly the keys ${keys.join(', ')}, in that order.`)
}

function check(holds, message) {
  if (!holds) throw new Error(message)
}

const isText = (value) => typeof value === 'string' && value !== ''
const isSha256 = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const isPathSegment = (segment) => !['', '.', '..'].includes(segment)

async function checkFileNames(directory, { artifacts }) {
  const expected = new Set([manifestName, ...artifacts.map(({ file }) => file)])
  const entries = await readdir(directory, { withFileTypes: true })
  const present = new Set(entries.map(({ name }) => name))
  const problems = [
    ...[...expected].filter((name) => !present.has(name)).map((name) => `${name} is missing`),
    ...[...present].filter((name) => !expected.has(name)).map((name) => `${name} is not in the manifest`),
    ...entries.filter((entry) => expected.has(entry.name) && !entry.isFile()).map(({ name }) => `${name} is not a regular file`),
  ]
  if (problems.length) throw new Error(`Candidate ${directory} does not match its manifest: ${problems.join('; ')}.`)
}

async function checkContent(directory, { file, bytes, sha256: expected }) {
  const content = await readNamed(join(directory, file), `artifact ${file}`)
  if (content.length === bytes && sha256(content) === expected) return
  throw new Error(
    `Candidate ${directory} does not match its manifest: ${file} has changed. ` +
      `Expected ${bytes} bytes with sha256 ${expected}, found ${content.length} bytes with ${sha256(content)}.`,
  )
}
