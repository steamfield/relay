/**
 * One entry for each type of diagram, for the tests that open every type from every other. A new type adds
 * an entry here and changes no test.
 *
 * Every source has the line `%%@relay 1`. The tests write `%%@view` and `%%@same` under it, so it goes where
 * the type takes its settings.
 */
export const types = [
  {
    type: 'flowchart',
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
]
