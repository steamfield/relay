/** Decides whether a tag, the package's version and the changelog describe the same release. */

/** A finished version such as 1.2.3, or a release candidate for one such as 1.2.3-rc.1. */
const releasableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-rc\.(0|[1-9]\d*))?$/

/** Returns the text under the heading `## <version>`, or null when the changelog has no such heading. */
function sectionFor(version, changelog) {
  const lines = changelog.split(/\r?\n/)
  const heading = lines.findIndex((line) => line.trimEnd() === `## ${version}`)
  if (heading === -1) return null
  const following = lines.slice(heading + 1)
  const nextHeading = following.findIndex((line) => line.startsWith('## '))
  return following
    .slice(0, nextHeading === -1 ? undefined : nextHeading)
    .join('\n')
    .trim()
}

const refuse = (message) => ({ ok: false, message })

/**
 * Returns the release notes when the three agree, or a sentence that says what to fix.
 *
 * @param release.tag - The git tag, such as `v1.2.3`.
 * @param release.version - The version in `package.json`.
 * @param release.changelog - The whole text of `CHANGELOG.md`.
 */
export function checkRelease({ tag, version, changelog }) {
  if (!releasableVersion.test(version))
    return refuse(`package.json has version "${version}". Change it to the form 1.2.3 or 1.2.3-rc.1.`)
  if (tag !== `v${version}`)
    return refuse(
      `The tag is "${tag}", but package.json has ${version}. Tag it v${version}, or change the version.`,
    )
  const notes = sectionFor(version, changelog)
  if (notes === null) return refuse(`CHANGELOG.md has no "## ${version}" heading. Add one with what changed.`)
  if (!notes) return refuse(`CHANGELOG.md has nothing under "## ${version}". Write what changed.`)
  return { ok: true, notes }
}
