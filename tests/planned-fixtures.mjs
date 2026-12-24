/**
 * A shop with one, two and five tasks planned for Payments, as a document and as what publishing gives its figures.
 * `views` has the tasks by the path of the view that lists them. The figure ID is made up, because a real one
 * holds a hash of the document.
 */
const fence = (body) => '```mermaid\n' + body.trim() + '\n```\n\n'

/** The system on its own. Its first view and the one inside Payments both draw a part called Card provider. */
export const shop = fence(`
flowchart LR
  orders[Orders] --> payments[Payments]
  payments --> bank[Card provider]
  %%@relay 1
  %%@view shop "Online shop"
  %%@step order "An order comes in"
  %%@send orders -> payments "Order 1042"
  %%@step charge "Payments charges the card"
  %%@send payments -> bank "Charge $42"
`) + fence(`
flowchart LR
  charge[Charge card] --> retries[Retries]
  %%@relay 1
  %%@view shop.payments
  %%@step try "The first try fails"
  %%@send charge -> retries "Try again"
`)

const plan = (body) => fence(`
gantt
  title Checkout rebuild
  dateFormat YYYY-MM-DD
  %%@relay 1
  %%@view plan
${body}`)

const planned = (task, name, when, more) =>
  ({ task, name, when, title: 'Checkout rebuild', plan: 'plan', figureId: 'plan-v0', ...more })
const active = { status: 'active' }

/** One task for Payments, which has a diagram of its own. */
export const one = {
  source: plan(`
  %%@changes provider shop.payments
  Move to the new card provider :provider, 2027-01-11, 12d`) + shop,
  views: { 'shop.payments': [planned('provider', 'Move to the new card provider', '11 to 22 January')] },
}

/** One under way that also changes Card provider, which has no diagram, and one that hasn't started. */
export const two = {
  source: plan(`
  %%@changes provider shop.payments shop.bank
  %%@changes refunds shop.payments
  Move to the new card provider :active, provider, 2027-01-11, 12d
  Refunds in one click          :refunds, 2027-02-01, 5d`) + shop,
  views: {
    shop: [planned('provider', 'Move to the new card provider', '11 to 22 January', { ...active, parts: ['Card provider'] })],
    'shop.payments': [
      planned('provider', 'Move to the new card provider', '11 to 22 January', active),
      planned('refunds', 'Refunds in one click', '1 to 5 February'),
    ],
  },
}

/** Five for Payments, written out of order, and one that's done. The line names three of them. */
export const five = {
  source: plan(`
  %%@changes rules shop.payments
  %%@changes receipts shop.payments
  %%@changes gifts shop.payments
  %%@changes refunds shop.payments
  %%@changes retry shop.payments.retries
  %%@changes provider shop.payments
  Agree on card rules           :done, rules, 2027-01-04, 5d
  Receipts by email             :receipts, 2027-03-01, 5d
  Gift cards                    :gifts, 2027-03-08, 12d
  Refunds in one click          :refunds, 2027-02-01, 5d
  Retry failed charges          :retry, 2027-02-08, 5d
  Move to the new card provider :active, provider, 2027-01-11, 12d`) + shop,
  views: {
    'shop.payments': [
      planned('provider', 'Move to the new card provider', '11 to 22 January', active),
      planned('refunds', 'Refunds in one click', '1 to 5 February'),
      planned('retry', 'Retry failed charges', '8 to 12 February', { parts: ['Retries'] }),
      planned('receipts', 'Receipts by email', '1 to 5 March'),
      planned('gifts', 'Gift cards', '8 to 19 March'),
    ],
  },
}
