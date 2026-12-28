/** Tells the check of an author's colors what a theme's print puts behind the words of a job. */
import type { BehindJobs } from '../color/author.js'
import type { Token } from '../color/ink.js'
import { job } from '../color/jobs.js'
import { allPrints } from './prints/all.js'

export const behindJobs: BehindJobs = (part, look, palette, mode) => {
  const kind = job(part)
  const behind = look && allPrints.print[look.print]?.behind
  if (!behind || !kind || kind === 'gateway') return
  const color = (token: Token) => ({ token, mode, value: palette[mode][token] })
  const face = part.shape === 'diamond' ? 'tint' : 'face'
  return behind(color(kind), color(face), { palette, mode }).map(({ value }) => value)
}
