/**
 * One entry for each type of diagram, for the tests that open every type from every other. A new type adds
 * an entry here and changes no test.
 *
 * Every source has the line `%%@relay 1`. The tests write `%%@view` and `%%@same` under it, so it goes where
 * the type takes its settings.
 *
 * `shares` lists the types that can hold this one and give it their neighbors, by ID. Inside any other type
 * the same ID is a part of its own, so there the tests borrow the neighbor with `%%@same`.
 */
export const types = [
  {
    type: 'flowchart',
    shares: ['flowchart', 'sequence'],
    /** What the opener shows when `inside` is in it. The borrowed part isn't counted. */
    words: '2 inside',
    /** The diagram a reader starts from, where `opens` is an ID that has a diagram inside. */
    outside: {
      source: `flowchart LR
  shopper[Shopper] --> desk[Till]
  stock[(Stock)] --> van[Van]

  %%@relay 1
`,
      opens: 'desk',
      name: 'Till',
      /** How the source names `opens`. Only in a type where Mermaid accepts an embedded block. */
      named: 'desk[Till]',
      /** An ID with a link to `opens`, so the diagram inside can draw it as a neighbor. */
      neighbor: 'shopper',
      /** An ID with no link to `opens`, so the diagram inside has to borrow it. */
      elsewhere: 'stock',
    },
    /** The diagram inside. It calls the borrowed part `shelf`, and draws the opened part if its type can. */
    inside: ({ neighbor }) => `flowchart LR
  ${neighbor} --> scan[Scan] --> total[Total]
  total --> shelf

  %%@relay 1
`,
  },
  {
    type: 'sequence',
    shares: ['flowchart', 'sequence'],
    words: '3 messages',
    outside: {
      source: `sequenceDiagram
  %%@relay 1
  participant buyer as Buyer
  participant desk as Till
  participant depot as Depot
  participant driver as Driver
  buyer->>desk: Ask for a price
  desk-->>buyer: Price
  driver->>depot: Collect
`,
      opens: 'desk',
      name: 'Till',
      neighbor: 'buyer',
      elsewhere: 'depot',
    },
    inside: ({ opens, neighbor }) => `sequenceDiagram
  %%@relay 1
  ${neighbor}->>${opens}: Pay
  ${opens}->>shelf: Take one
  ${opens}-->>${neighbor}: Receipt
`,
  },
  {
    type: 'state',
    shares: ['state'],
    /** The start isn't counted either. */
    words: '2 states',
    outside: {
      source: `stateDiagram-v2
  state "Packing" as packing
  [*] --> waiting
  waiting --> packing
  returned --> repaid

  %%@relay 1
`,
      opens: 'packing',
      name: 'Packing',
      named: 'state "Packing" as packing',
      neighbor: 'waiting',
      elsewhere: 'returned',
    },
    inside: ({ neighbor }) => `stateDiagram-v2
  ${neighbor} --> picking
  [*] --> picking
  picking --> boxed
  boxed --> shelf

  %%@relay 1
`,
  },
  {
    type: 'er',
    shares: ['er'],
    words: '2 tables',
    outside: {
      source: `erDiagram
  invoice["Invoice"] {
    int id PK
  }
  client ||--o{ invoice : gets
  carton ||--|{ parcel : holds

  %%@relay 1
`,
      opens: 'invoice',
      name: 'Invoice',
      neighbor: 'client',
      elsewhere: 'carton',
    },
    inside: ({ neighbor }) => `erDiagram
  ${neighbor} ||--o{ entry : has
  entry {
    int id PK
  }
  entry }o--|| rate : uses
  rate ||--o{ shelf : "is kept on"

  %%@relay 1
`,
  },
  {
    type: 'class',
    shares: ['class'],
    /** The interface is a small round part and the note isn't a class, so neither is counted. */
    words: '2 classes',
    outside: {
      source: `classDiagram
  class ledger["Ledger"] {
    +total() Money
  }
  account --> ledger
  printer ..> paper

  %%@relay 1
`,
      opens: 'ledger',
      name: 'Ledger',
      neighbor: 'account',
      elsewhere: 'printer',
    },
    inside: ({ neighbor }) => `classDiagram
  class reader {
    -int row
    +next() Line
  }
  ${neighbor} --> reader
  reader ..> rule : checks
  rule --> shelf
  readable ()-- reader
  note for rule "One for each country"

  %%@relay 1
`,
  },
]
