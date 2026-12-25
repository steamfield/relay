/** One small example of each kind of diagram Relay draws, each about something a reader already knows. */
import type { Draft } from "../../live/editor";

/** A change to the end of one line, which the demonstration types. */
type Edit = { line: string; erase: string; type: string };

export type Kind = {
  id: string;
  name: string;
  /** The question this kind of diagram answers. */
  answers: string;
  /** The lines inside the Mermaid block. */
  source: string;
  /** Only the kinds the demonstration goes through have one. */
  edit?: Edit;
};

/** In the order of the tabs. The demonstration goes through the ones with an edit. */
export const kinds: readonly Kind[] = [
  {
    id: "gantt",
    name: "Gantt",
    answers: "When does each task happen?",
    source: `gantt
  dateFormat YYYY-MM-DD
  section Kitchen
  Take out the old one :done, out, 2027-03-01, 3d
  Pipes and wiring :active, pipes, after out, 5d
  Cabinets :cabinets, after pipes, 4d
  section Finish
  Paint :paint, after cabinets, 3d
  Cook dinner :milestone, dinner, after paint, 0d`,
    edit: {
      line: "  Pipes and wiring :active, pipes, after out, 5d",
      erase: "5d",
      type: "9d",
    },
  },
  {
    id: "xychart",
    name: "XY chart",
    answers: "How do the amounts compare?",
    source: `xychart
  title "Bikes rented a day"
  x-axis [Apr, May, Jun, Jul, Aug, Sep]
  y-axis "Bikes" 0 --> 600
  bar "This year" [180, 260, 390, 520, 540, 350]
  line "Last year" [150, 230, 340, 450, 480, 420]`,
    edit: {
      line: '  bar "This year" [180, 260, 390, 520, 540, 350]',
      erase: "350]",
      type: "580]",
    },
  },
  {
    id: "state",
    name: "State",
    answers: "What stages does one thing go through?",
    source: `stateDiagram-v2
  direction LR
  [*] --> Requested
  Requested --> Approved: manager agrees
  Requested --> Refused: over budget
  Approved --> Booked: seats found
  Booked --> [*]
  Refused --> [*]`,
    edit: {
      line: "  Refused --> [*]",
      erase: "",
      type: "\n  Refused --> Requested: ask again",
    },
  },
  {
    id: "pie",
    name: "Pie",
    answers: "How is a whole divided?",
    source: `pie showData
  title Where a week of support went
  "Questions" : 42
  "Bugs" : 27
  "Billing" : 19
  "Ideas" : 12`,
    edit: { line: '  "Ideas" : 12', erase: "12", type: "34" },
  },
  {
    id: "sequence",
    name: "Sequence",
    answers: "Who says what, in what order?",
    source: `sequenceDiagram
  actor guest as Guest
  participant desk as Front desk
  participant room as Room lock
  guest->>desk: Check in
  desk->>room: Make a key for 214
  room-->>desk: Key ready
  desk-->>guest: Your key
  guest->>room: Tap the key
  room-->>guest: Door opens`,
  },
  {
    id: "flowchart",
    name: "Flowchart",
    answers: "What are the parts, and how do they connect?",
    source: `flowchart LR
  phone[Phone call] --> triage{Urgent?}
  web[Web form] --> triage
  triage -->|yes| nurse[Nurse on duty]
  triage -->|no| queue[Morning list]
  triage -.-> records[(Records)]`,
  },
  {
    id: "er",
    name: "Data model",
    answers: "What data does the system store?",
    source: `erDiagram
  direction LR
  MEMBER ||--o{ LOAN : takes
  BOOK ||--o{ LOAN : "is lent in"
  MEMBER {
    int id PK
    string name
    date joined
  }
  BOOK {
    int id PK
    string title
    string author
  }
  LOAN {
    int id PK
    date due
    date returned
  }`,
  },
  {
    id: "mindmap",
    name: "Mindmap",
    answers: "What belongs under one topic?",
    source: `mindmap
  root((Conference))
    Venue
      Rooms
      Catering
    Speakers
      Travel
      Slides
    Tickets
      Early price
      Students`,
  },
  {
    id: "class",
    name: "Class",
    answers: "How does the code fit together?",
    source: `classDiagram
  class Notifier {
    <<interface>>
    +send(message)
  }
  class Email {
    -address
    +send(message)
  }
  class Text {
    -phone
    +send(message)
  }
  Notifier <|.. Email
  Notifier <|.. Text`,
  },
  {
    id: "timeline",
    name: "Timeline",
    answers: "What happened in each period?",
    source: `timeline
  title A small bakery
  section Market
    2019 : Market stall
         : Sourdough only
    2020 : Home delivery
  section Shops
    2021 : First shop
         : Four people
    2023 : Online orders
  section Growing
    2026 : Second shop
         : Night baking
         : Twelve people`,
  },
  {
    id: "git",
    name: "Git graph",
    answers: "How do branches split and merge?",
    source: `gitGraph
  commit id: "Checkout"
  branch search
  commit id: "Index"
  checkout main
  commit id: "Fix login" tag: "v1.1"
  checkout search
  commit id: "Ranking"
  checkout main
  branch refunds
  commit id: "Refund form"
  checkout main
  merge search tag: "v1.2"
  checkout refunds
  commit id: "Emails"
  commit id: "Partial refunds"
  checkout main
  merge refunds tag: "v2.0"`,
  },
];

const FENCE = "```";

/** A kind's source as the Markdown file the compiler reads. */
export const fileOf = (source: string) => ({
  markdown: `${FENCE}mermaid\n${source}\n${FENCE}`,
  linesBefore: 1,
});

/** How many keys an edit takes. */
export const strokesIn = ({ erase, type }: Edit) => erase.length + type.length;

/**
 * A kind's lines with its edit made up to `strokes` keys.
 *
 * @param strokes Leave it out for the lines before the edit.
 */
export function draftOf({ id, source, edit }: Kind, strokes = 0): Draft {
  const lines = source.split("\n");
  if (!edit || strokes === 0) return { lines, added: { from: 0, to: 0 } };
  const at = lines.indexOf(edit.line);
  if (at < 0 || !edit.line.endsWith(edit.erase))
    throw new Error(`The ${id} example has no line that ends as its edit expects.`);
  const kept = edit.line.slice(0, edit.line.length - Math.min(strokes, edit.erase.length));
  const typed = edit.type.slice(0, Math.max(0, strokes - edit.erase.length));
  const changed = `${kept}${typed}`.split("\n");
  // A line the edit only adds to is not part of what it changed.
  const from = edit.type.startsWith("\n") ? at + 1 : at;
  return {
    lines: [...lines.slice(0, at), ...changed, ...lines.slice(at + 1)],
    added: { from, to: at + changed.length },
  };
}

/** The lines once a kind's edit is made, or as they are when it has none. */
export const editedDraft = (kind: Kind) => draftOf(kind, kind.edit && strokesIn(kind.edit));
