/** Copies one commit into a clean temporary project, so ignored files can never reach an artifact. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, lstat, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const maxGitOutputBytes = 64 * 1024 * 1024
const maxNamedChanges = 10
/** The command has its own lockfile. It links the library, so the root is installed first. */
const commandFolder = 'apps/cli'

/**
 * Exports and installs the project's files. Call `close` to remove the copy.
 * A clean project is exported from the commit itself. With `allowDirty`, a changed project is copied
 * from the working tree, including untracked files that git does not ignore.
 *
 * @throws When the project is not the root of a git checkout, has changes without `allowDirty`, contains
 * a nested repository, or fails to install.
 */
export async function exportSource({ project, allowDirty }) {
  const revision = readRevision(project)
  refuseNestedRepositories(project)
  const changes = readChanges(project)
  const dirty = changes.length > 0
  if (dirty && !allowDirty) throw new Error(describeChanges(project, changes))

  const directory = await mkdtemp(join(tmpdir(), 'relay-source-'))
  const close = () => rm(directory, { recursive: true, force: true })
  try {
    if (dirty) await copyWorkingTree(project, directory)
    else copyCommit(project, directory)
    install(project, directory)
    const command = join(directory, commandFolder)
    if (existsSync(command)) install(join(project, commandFolder), command)
    const lockfile = createHash('sha256')
      .update(await readFile(join(directory, 'package-lock.json')))
      .digest('hex')
    return { directory, revision, dirty, lockfile, close }
  } catch (error) {
    await close()
    throw error
  }
}

function git(project, ...args) {
  try {
    return execFileSync('git', args, {
      cwd: project,
      encoding: 'utf8',
      maxBuffer: maxGitOutputBytes,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    throw new Error(`Cannot read ${project} with git: ${error.message}`, { cause: error })
  }
}

/** File names come back NUL-separated because git quotes spaces and accents in its line format. */
const gitNames = (project, ...args) => git(project, ...args).split('\0').filter(Boolean)

function readRevision(project) {
  const prefix = git(project, 'rev-parse', '--show-prefix').trim()
  if (prefix) throw new Error(`Cannot build ${project}: it is the folder ${prefix} inside a git checkout, not its root.`)
  return git(project, 'rev-parse', '--verify', 'HEAD').trim()
}

function readChanges(project) {
  const statusCodeLength = 'XY '.length
  return gitNames(project, 'status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all').map((entry) =>
    entry.slice(statusCodeLength),
  )
}

/** Git lists a nested repository as one entry without its files, so an export would silently miss them. */
function refuseNestedRepositories(project) {
  const submodules = gitNames(project, 'ls-files', '-z', '--stage')
    .filter((entry) => entry.startsWith('160000 '))
    .map((entry) => entry.slice(entry.indexOf('\t') + 1))
  const untracked = gitNames(project, 'ls-files', '-z', '--others', '--exclude-standard').filter((name) => name.endsWith('/'))
  const [nested] = [...submodules, ...untracked]
  if (nested) throw new Error(`Cannot build ${project}: ${nested} is a separate git repository. Remove it or add it to .gitignore.`)
}

function describeChanges(project, changes) {
  const named = changes.slice(0, maxNamedChanges).join(', ')
  const unnamed = changes.length - maxNamedChanges
  const rest = unnamed > 0 ? ` and ${unnamed} more` : ''
  return `Cannot build ${project}: it has local changes in ${named}${rest}. Commit them or pass --allow-dirty.`
}

/**
 * Writes the index, which equals the commit in a clean project. Reading the working tree instead would
 * pick up edits that git was told to overlook with skip-worktree.
 */
function copyCommit(project, directory) {
  git(project, 'checkout-index', '--all', '--ignore-skip-worktree-bits', `--prefix=${directory}/`)
}

async function copyWorkingTree(project, directory) {
  for (const name of await listWorkingFiles(project)) {
    const copy = join(directory, name)
    await mkdir(dirname(copy), { recursive: true })
    try {
      await cp(join(project, name), copy, { verbatimSymlinks: true })
    } catch (error) {
      throw new Error(`Cannot copy ${name} from ${project}: ${error.message}`, { cause: error })
    }
  }
}

async function listWorkingFiles(project) {
  const deleted = new Set(gitNames(project, 'ls-files', '-z', '--deleted'))
  const listed = gitNames(project, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate')
  const present = []
  for (const name of listed) {
    if (deleted.has(name)) continue
    // Git still lists a tracked file that a directory replaced, next to the files now inside that directory.
    const replaced = listed.some((other) => other.startsWith(`${name}/`)) && (await lstat(join(project, name))).isDirectory()
    if (!replaced) present.push(name)
  }
  return present
}

function install(project, directory) {
  try {
    execFileSync('npm', ['ci', '--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund'], {
      cwd: directory,
      encoding: 'utf8',
      stdio: ['ignore', 'ignore', 'pipe'],
    })
  } catch (error) {
    throw new Error(`Cannot install the exported copy of ${project}: ${error.message}`, { cause: error })
  }
}
