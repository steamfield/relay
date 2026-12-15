/** Read the canonical author documents. All variants keep their derivation here. */
import { readFileSync } from 'node:fs'
export const document = (name) => readFileSync(new URL('../' + name + '.md', import.meta.url), 'utf8')
export const bodies = (name) =>
  [...document(name).matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map((m) => m[1])
const [rr, foreman, billing] = bodies('Scenarios')
const [checkout] = bodies('Language')
const [shop] = bodies('Examples/shop')
const [platform] = bodies('Examples/platform')
const plain = (s) => s.replace(/^\s*%%@.*$/gm, '').trim()
const newGraph =
  'flowchart LR\n  readers[Subscribers] --> edge(Podcast player)\n  edge -->|Stream| audio[(Episodes)]\n  edge -.->|Sync| progress[Listening history]'
export const cases = {
  checkout,
  rr,
  foreman,
  billing,
  shop,
  platform,
  'plain-billing': plain(billing),
  'plain-checkout': plain(checkout),
  podcast: newGraph,
}
export function value(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics), { cause: result.diagnostics[0].cause })
  return result.value
}
