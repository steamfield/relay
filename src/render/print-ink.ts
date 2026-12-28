/** Chooses lettering for jobs whose print shows more than one color behind the words. */
import { textRatio } from '../color/derive.js'
import type { Job } from '../color/jobs.js'
import { contrast } from '../color/value.js'
import type { DrawnLook } from './look.js'
import { platesFor, type Color, type Surface } from './plates.js'

/** Keep both inks on the words so a page can change mode without drawing again. */
export function onPrint(letters: Surface, kind: Job, look: DrawnLook, tinted: boolean): Surface {
  const { ground, print } = look
  if (!print.behind) return letters
  const behind = print.behind
  function inks(mode: Color['mode']) {
    const on = { ...ground, mode }
    const p = platesFor({ ...look, ground: on }).ordinary
    const colors = behind(p[kind], tinted ? p.tint : p.face, on)
    return (pen: Color) => {
      const preferred = pen.shade?.[mode] ?? p[pen.token as keyof typeof p].value
      const ratio = (ink: string) => Math.min(...colors.map(({ value }) => contrast(ink, value)))
      if (ratio(preferred) >= textRatio) return preferred
      if (ratio(p.ink.value) >= textRatio) return p.ink.value
      return ratio('#000000') > ratio('#ffffff') ? '#000000' : '#ffffff'
    }
  }
  const day = inks('light'), night = inks('dark')
  function readable(pen: Color): Color {
    // An author's was checked against the same colors when the scene was painted, with a warning if it changed.
    if (pen.token === 'own') return pen
    const shade = { light: day(pen), dark: night(pen) }
    return { token: 'shade', mode: ground.mode, value: shade[ground.mode], shade }
  }
  return { ...letters, ink: readable(letters.ink), muted: readable(letters.muted), action: readable(letters.action) }
}
