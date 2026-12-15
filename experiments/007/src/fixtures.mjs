// Fixture loading and derived variants (node only). Every variant is a string edit of
// the checked-in example, with the edit recorded so the digest in evidence/ is explained.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const read = (f) => fs.readFileSync(path.join(root, 'Examples', f), 'utf8');

export const platform = read('platform.md');
export const shop = read('shop.md');

function edit(src, from, to) {
  if (!src.includes(from)) throw new Error(`variant anchor missing: ${from}`);
  return src.replace(from, to);
}

// Drop the closing prose sentence so appended fences stay in the same run.
const stripTail = (s) => s.trimEnd().replace(/\n\n[^`\n][^\n]*$/, '');

const GROUP_VIEW = `
\`\`\`mermaid
flowchart TB
  gateway[API gateway] --> auth[Auth]
  gateway ==> orders[Orders]
  gateway --> catalog[Catalog]
  gateway --> search[Search]
  auth --> users[(Users)]
  auth --> sessions[(Sessions)]
  orders ==> db[(Orders)]
  orders ==> events[order.events]
  orders --> payments[Payments]
  catalog --> products[(Catalog)]
  catalog --> cache[(Cache)]
  search --> cache
  search --> index[(Search index)]

  %%@relay 1
  %%@view shop.services
\`\`\`
`;

export function variants() {
  const v = {};
  const add = (name, markdown, derivation) => { v[name] = { markdown, derivation, digest: sha(markdown) }; };
  add('platform', platform, 'Examples/platform.md unchanged');
  add('shop', shop, 'Examples/shop.md unchanged');
  add('platform+group', stripTail(platform) + '\n' + GROUP_VIEW,
    'platform.md, trailing sentence dropped, plus a fourth fence "shop.services" targeting the named group Services (4 members, 9 outside neighbors)');
  add('platform+rename', edit(edit(platform, 'orders[Orders]\n    catalog', 'orders[Order service]\n    catalog'), 'http --> payclient[Payment client]', 'http --> payclient[Charge client]'),
    'platform.md with the Orders service label changed to "Order service" and Payment client renamed "Charge client" in the Orders fence (ids unchanged)');
  add('shop+rename', edit(shop, 'payments[Payments]\n  payments --> bank[Card provider]', 'payments[Charges]\n  payments --> bank[Card provider]'),
    'shop.md with the root label Payments changed to Charges (id unchanged)');
  // A real part's ID reused for an unrelated local part, which the neighbor rule misreads as the boundary neighbor.
  add('platform+collision', edit(platform, '  writer -.-> outbox[Outbox relay]', '  writer -.-> outbox[Outbox relay]\n  writer --> db2[Write cache]').replace('db2[Write cache]', 'db[Write cache]'),
    'platform.md; in the Orders fence a new local part with id db (label "Write cache") collides with the neighbor db (store "Orders")');
  add('platform+collision-fixed', edit(platform, '  writer -.-> outbox[Outbox relay]', '  writer -.-> outbox[Outbox relay]\n  writer --> wcache[Write cache]'),
    'same as platform+collision with the smallest remedy: the new local part gets a different id (wcache)');
  add('shop+collision', edit(shop, '  api -->|Timeout| retry[Retries]', '  api -->|Timeout| retry[Retries]\n  api --> orders[Pending orders]'),
    'shop.md; in the Payments fence a new local part with id orders (label "Pending orders") collides with the neighbor orders (service Orders)');
  add('shop+collision-fixed', edit(shop, '  api -->|Timeout| retry[Retries]', '  api -->|Timeout| retry[Retries]\n  api --> pending[Pending orders]'),
    'same as shop+collision with the remedy: id pending');
  add('shop+collision-drift', edit(shop, '  worker --> bank[Card provider]', '  worker --> bank[Bank file]'),
    'shop.md; in the Retries fence the part with id bank is relabelled "Bank file", as if it were a new part, while Payments has a neighbor bank (Card provider)');
  // Unrelated reuse: events is a root part but not a neighbor of Payment client.
  add('platform+unrelated-reuse', edit(platform, '  retry ==> breaker[Circuit breaker]', '  retry ==> breaker[Circuit breaker]\n  retry -.-> events[Retry events]'),
    'platform.md; in the Payment client fence a local part with id events (label "Retry events"), the same id as the unrelated queue at the root');
  add('shop+orphan', edit(shop, '%%@view shop.payments\n', '%%@view shop.nope\n'),
    'shop.md with the Payments view renamed to shop.nope, which targets nothing, so its child Retries loses its parent');
  add('platform+boundary-target', stripTail(platform) + `
\`\`\`mermaid
flowchart TB
  gateway[API gateway] --> http[HTTP handler]

  %%@relay 1
  %%@view shop.orders.gateway
\`\`\`
`, 'platform.md plus a view targeting boundary part gateway inside Orders');
  add('shop+conflict', stripTail(shop) + `
\`\`\`mermaid
flowchart LR
  a[A] --> b[B]

  %%@relay 1
  %%@view shop.orders
\`\`\`
`, 'shop.md plus a second block declaring shop.orders');
  return v;
}
