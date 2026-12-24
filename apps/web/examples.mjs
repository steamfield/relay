// The static build inlines public example files. No user document is fetched.
import { examples as source } from '../../scripts/demo/examples.mjs'
import walkthrough from '../../Examples/relay-walkthrough.md'
import sequence from '../../Examples/checkout.md'
import plan from '../../Examples/plan.md'
import pie from '../../Examples/pie.md'
import xychart from '../../Examples/xychart.md'
import mindmap from '../../Examples/mindmap.md'
import timeline from '../../Examples/timeline.md'
import gitGraph from '../../Examples/git-graph.md'
import colors from '../../Examples/colors.md'
import inside from '../../Examples/inside.md'
const { shop, platform, rr, foreman, billing } = source
const starter = shop.slice(shop.indexOf('```mermaid'), shop.lastIndexOf('```') + 3)

/** Markdown shared by the Playground and Read example menu. */
export const examples = {
  starter,
  shop,
  platform,
  rr,
  foreman,
  billing,
  checkout: source['plain-checkout'],
  walkthrough,
  sequence,
  state: `\`\`\`mermaid
stateDiagram-v2
  [*] --> Placed
  Placed --> Paid : card approved
  Paid --> Delivered : parcel arrives
  Delivered --> [*]

  %%@relay 1
  %%@step pay "The bank approves the payment"
  %%@send Placed -> Paid
  %%@step deliver "The customer receives the parcel"
  %%@send Paid -> Delivered
\`\`\``,
  er: `\`\`\`mermaid
erDiagram
  Customer {
    string name
    string email
  }
  Orders {
    date placed
    string status
  }
  Customer ||..o{ Orders : places
\`\`\``,
  class: `\`\`\`mermaid
classDiagram
  class Customer {
    +String name
    +placeOrder() Order
  }
  class Order {
    -String number
    +pay(method) Receipt
  }
  Customer --> Order : places
\`\`\``,
  plan,
  pie,
  xychart,
  mindmap,
  timeline,
  gitGraph,
  colors,
  inside,
}
