/** The diagrams a reader can see in each theme: one order in a small shop, told by six kinds of diagram. */

export type Example = {
  id: string;
  /** What the kind is called in the list. */
  name: string;
  /** The end of "Redrawn as". */
  spoken: string;
  /** What the drawing shows, for someone who can't see it. */
  shows: string;
  /** The lines inside the Mermaid block. */
  source: string;
};

/** Every example by its id, in the order they are shown. They have similar heights, so none leaves much room empty. */
export const examples = {
  flowchart: {
    id: "flowchart",
    name: "Flowchart",
    spoken: "a flowchart",
    shows:
      "Shop sends an order to Orders. Orders waits while Orders DB saves it, and puts a receipt in the queue of Receipts.",
    source: `flowchart LR
  shop[Shop] --> orders[Orders]
  orders --> db[(Orders DB)]
  orders -.-> receipts[Receipts]

  %%@relay 1
  %%@kind shop client
  %%@kind receipts queue
  %%@poster save
  %%@step order "A customer places an order"
  %%@send shop -> orders "Order"
  %%@state orders running
  %%@step save "Orders waits until the order is saved"
  %%@send orders -> db "Save"
  %%@send orders -> receipts
  %%@state orders waiting "For Orders DB"`,
  },
  sequence: {
    id: "sequence",
    name: "Sequence",
    spoken: "a sequence",
    shows:
      "Shop places an order with Orders. Orders saves it in Orders DB and answers with a number.",
    source: `sequenceDiagram
  participant shop as Shop
  participant orders as Orders
  participant db as Orders DB
  shop->>orders: Place order
  activate orders
  orders->>db: Save it
  orders-->>shop: Order 1042
  deactivate orders`,
  },
  state: {
    id: "state",
    name: "State",
    spoken: "a state diagram",
    shows: "A placed order is sent once it is paid, or canceled when it isn’t.",
    source: `stateDiagram-v2
  direction LR
  [*] --> Placed
  Placed --> Sent: paid
  Placed --> Canceled: not paid
  Sent --> [*]`,
  },
  gantt: {
    id: "gantt",
    name: "Gantt",
    spoken: "a Gantt chart",
    shows: "The plan for a new order page: design, build, then the launch.",
    source: `gantt
  dateFormat YYYY-MM-DD
  section Order page
  Design :done, design, 2027-03-01, 4d
  Build :active, build, after design, 7d
  Launch :milestone, launch, after build, 0d`,
  },
  pie: {
    id: "pie",
    name: "Pie",
    spoken: "a pie chart",
    shows: "Where orders come from: website 54, app 31, phone 15.",
    source: `pie showData
  title Where orders come from
  "Website" : 54
  "App" : 31
  "Phone" : 15`,
  },
  er: {
    id: "er",
    name: "Data model",
    spoken: "a data model",
    shows:
      "A customer has a name and an email, and places orders. An order has a date and a product.",
    source: `erDiagram
  direction LR
  CUSTOMER ||--o{ ORDER : places
  CUSTOMER {
    int id PK
    string name
    string email
  }
  ORDER {
    int id PK
    date placed
    string product
  }`,
  },
} as const satisfies Record<string, Example>;
