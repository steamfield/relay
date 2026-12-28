/** The same four diagrams for every theme. The first is a story whose payment waits for the bank. */
const grouped = `flowchart LR
  shop[Shop] ==> gate[Gateway]
  gate ==> orders
  subgraph core [Checkout]
    orders[Orders] ==> payments[Payments]
    orders --> db[(Orders DB)]
    payments -.-> queue[Retries]
  end
  payments ==> bank[Bank]

  %%@relay 1
  %%@view checkout "Checkout"
  %%@kind shop client
  %%@kind gate gateway
  %%@kind queue queue
  %%@kind bank external
  %%@step order "A customer places an order"
  %%@send shop -> gate
  %%@send gate -> orders "Order"
  %%@state orders running
  %%@step timeout "The bank doesn’t answer, so the payment waits"
  %%@send orders -> payments "Charge"
  %%@send payments -> bank "Charge" blocked
  %%@state orders done "Saved"
  %%@state payments waiting "Retry in 1 min"
`
export const map = grouped.replace(/  subgraph.*\n/, '').replace('  end\n', '')
/** A plain drawing, where a part is filled with the color of its job, and with a group. */
export const still = grouped.split('  %%@step')[0]

export const talk = `sequenceDiagram
  participant checkout as Checkout
  participant payments as Payments
  participant bank as Bank
  checkout->>payments: Pay for order
  payments->>bank: Charge $42
  alt Approved
    bank-->>payments: Approved
    payments-->>checkout: Paid
  else Declined
    bank-->>payments: Declined
  end
`

export const chart = `xychart-beta
  title "Orders by month"
  x-axis [Jan, Feb, Mar, Apr, May, Jun]
  y-axis "Orders" 0 --> 120
  bar "Web" [42, 58, 61, 74, 90, 104]
  bar "Shops" [35, 38, 36, 41, 40, 47]
  line "Goal" [45, 55, 65, 75, 85, 95]
`

/** Shapes and links that mean different things, so they have to look different in every theme. */
export const shapes = `flowchart LR
  plain[Plain] --> framed[[Framed]]
  framed ==> round(Rounded)
  round -.-> pill([Pill])
  plain --> choice{Choice}
  choice --> flag{{Hexagon}}
  flag --> stack@{ shape: processes, label: "Stack" }
`
