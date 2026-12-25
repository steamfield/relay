/** What a pie says: a table of its slices with their shares. */
import { numbers } from '../../picture/numbers.js'
import type { PictureData } from '../../contract.js'
import { sharesOf, shareText } from '../../picture/pie/shares.js'
import { table, type PictureWords } from './markup.js'

export function pieWords({ slices }: Extract<PictureData, { kind: 'pie' }>): PictureWords {
  const shares = sharesOf(slices.map(({ value }) => value))
  const rows = slices.map(({ name, value }, i) => [name, numbers([value])[0], shareText(shares[i])])
  return {
    label: 'See the numbers',
    html: table(['Name', 'Value', 'Share'], rows),
    spoken: rows.map(([name, value, share]) => `${name}: ${value}, ${share}.`).join(' '),
  }
}
