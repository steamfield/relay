/** Load the actual authored documents and derive editable graph-only comparisons. */
import { readFileSync } from 'node:fs'
const read = (file) => readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
const blocks = (file) => read(file).match(/^```mermaid\n[\s\S]*?^```$/gm)
const [rr, foreman, billing] = blocks('Scenarios.md')
const checkout = blocks('Language.md')[0]
const shop = read('Examples/shop.md')
const platform = read('Examples/platform.md')
const plain = (source) => source.replace(/^\s*%%@.*$/gm, '').replace(/\n+\x60\x60\x60$/, '\n```')
const transfer = [
  '```mermaid',
  'flowchart LR',
  '  kiosk[Ticket kiosk] --> broker[Reservations]',
  '  broker --> hold[(Seat holds)]',
  '  broker --> desk[Ticket office]',
  '  desk --> gate[Entry scanner]',
  '```',
].join('\n')
const both = (a, b) => a + '\n\n## Another system\n\n' + b

/** The application never dispatches on the contents of an example. */
export const examples = {
  shop,
  platform,
  rr,
  foreman,
  billing,
  checkout,
  'plain-checkout': plain(checkout),
  'plain-billing': plain(billing),
  'plain-rr': plain(rr),
  'plain-foreman': plain(foreman),
  'plain-platform': plain(blocks('Examples/platform.md')[0]).replaceAll('==>', '-->'),
  transfer,
  podcast: [
    '```mermaid',
    'flowchart LR',
    '  readers[Subscribers] --> edge(Podcast player)',
    '  edge -->|Stream| audio[(Episodes)]',
    '  edge -.->|Sync| progress[Listening history]',
    '```',
  ].join('\n'),
  combined: both(shop, platform),
  duo: both(shop, shop),
}
