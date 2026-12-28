/** Sequences, tables and plans follow the look. */
import { fence, follows, read } from './look-fixtures.mjs'

await follows('sequence', fence('sequenceDiagram\n  participant A as Shop\n  participant B as Orders\n  loop Every hour\n    A->>+B: Ask\n    B-->>-A: Answer\n  end\n  Note over A,B: Both wait'))
await follows('er', fence('erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  CUSTOMER {\n    string id PK\n  }'))
await follows('class', fence('classDiagram\n  Animal <|-- Duck\n  Animal : +int age\n  Duck : +swim()'))
await follows('gantt', read('Examples/plan.md'))
