/** Draws with the theme and colors a person set, and leaves out a setting that can't be used. */

/** The name, without `relay.`, of the setting a problem comes from. Nothing when it's about the document. */
export const settingOf = ({ location }) =>
  ['theme', 'colors'].find((name) => location === name || location?.startsWith(name + '.'))

/**
 * A bad setting belongs to the editor, so the document is still drawn without it. The other one still counts.
 * @returns The drawing, and what was wrong with each setting that was left out.
 */
export async function drawWith(look, draw) {
  const result = await draw(look)
  const problem = result.ok ? undefined : result.diagnostics[0]
  const setting = problem && settingOf(problem)
  if (!setting || look[setting] === undefined) return { result, refused: [] }
  const next = await drawWith({ ...look, [setting]: undefined }, draw)
  return { ...next, refused: [problem, ...next.refused] }
}
