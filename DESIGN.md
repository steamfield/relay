# Relay design system

Switchboard is Relay's own look, and the one a diagram has unless its site picks another [theme](#themes). This document describes Switchboard. The Themes section says which parts of it hold in every theme.

Treat hierarchy, state meanings, interaction and accessibility as requirements. Validate numeric tokens against actual rendering in [Plan 02](Plans/02-static/02-feasibility.md).

The [quality bar](Quality-bar.md) is a release requirement. Match or exceed each reference at its own strongest moments. The default static rendering also needs to earn its place next to a hand-designed page, before any commands or host styling.

## What the reader should notice

On the rr poster the first observation should be “all three machines belong to Agent 1.” The next should be “two callers are waiting here on the laptop.” A reader should get both before touching Play. On Foreman's poster, one worker should stand out as waiting while its peers remain visibly busy.

The diagram should feel like a technical illustration set into the page. Use the page's background, deliberate whitespace and crisp paths. Let the title of each component carry more weight than its container. Reserve strong color for information that changes. Avoid a heavy application frame, decorative gradients, constant pulsing and badges on every surface. Switchboard has no background grid either.

## Themes

A site picks one theme for its diagrams, or changes one into its own. A document can't pick one. The looks are in `src/theme/themes.ts`.

| Theme | How a job's color shows | Corners | Outlines | Links | Paper | Font |
| --- | --- | --- | --- | --- | --- | --- |
| Switchboard | Flat color, moved down and to the right | small | regular | regular | plain | system |
| Press | Dots over a paler fill | square | heavy | heavy | plain | Bitter |
| Blueprint | A second line inside the outline, on a pale face | square | fine | fine | grid | system |
| Transit | The outline itself, on a tinted face | soft | heavy | track | plain | system |
| Blocks | A solid face with a darker side below and to the right | small | regular | heavy | plain | Rubik |

These are the sizes in px. The numbers in the rest of this document are Switchboard's: small corners, regular outlines and regular links.

| Choice | Value | Sizes |
| --- | --- | --- |
| Corners | square | 0 |
| | small | 4 on a part, 7 on a group |
| | soft | 8 on a part, 18 on a group |
| Outlines | fine | 1 at rest, 2.8 when critical |
| | regular | 1.25 at rest, 3 when critical |
| | heavy | 2.5 at rest, 5 when critical |
| Links | fine | 1.25 at rest, 2.6 when held |
| | regular | 1.5 at rest, 3 when held |
| | heavy | 2.25 at rest, 4.5 when held |
| | track | 3.2 at rest, 5.9 when held |

A print can add a little to an outline: Transit makes a colored one 0.2 px heavier. When two links in a drawing would touch, all its links get thinner. A part an author made round, and a state, keep their corners of 14 in every theme.

A team's own theme starts from one of these. It can set the corners, the outlines, the links, the font and the colors. How a job's color shows and the paper come from the theme it starts from.

### What no theme changes

Someone who has read one Relay diagram must be able to read the next one, whatever its theme.

- **Places.** Every part, link and word is where Switchboard has it. Layout never sees the theme, and the words fit in all three fonts.
- **Shapes, icons and words.** A cylinder keeps data and a diamond decides. The legend says the same.
- **Dashes and hatching.** A dotted link stays dotted, and someone else's part keeps its dashed outline and its hatching.
- **Weight.** A part that opens has a heavier outline than one at rest, a held one is heavier still, and a critical one is the heaviest. The main path is heavier than a link at rest, an active link heavier than that, and a held one the heaviest.
- **Amber means waiting.** No theme sets the `waiting` color. A team can.
- **The action color marks what is current.** Where this document says blue, Blueprint has rust on light paper and peach on dark.
- **An author's color** is one flat color behind the words in a plain drawing. A theme's dots and second lines never go over it.
- **A story keeps the face of a part clear,** so the job's color shows only at its edge or in its lines.
- **Contrast.** Text has 4.5 to 1 and lines that matter have 3 to 1, in light and dark, with a grid or dots behind them. The few lines that miss it are listed in the tests.
- **The playback controls** keep their shape and the system font. Only their colors follow the theme.

`checkTheme` in `tests/theme-checks.mjs` checks what can be measured of this for each theme, in every diagram type, light and dark, wide and on a phone.

## Anatomy and hierarchy

| Part | Visual contract | Behavior under pressure |
| --- | --- | --- |
| Figure | One bounded reading area. Use the page surface and whitespace without a frame. Keep the drawing dominant. | Width follows the containing column. Controls and prose can wrap independently of SVG geometry. |
| Group | A complete hairline outline with a short name inset into the top edge. Print a pale flat ground 9 px down and right of the outline, in the color most members carry. A group means ownership or location. | Reserve heading height before placing children. Route external links through clear perimeter space. Never treat a group title as a node. |
| Node | Align an optional role glyph with a sentence-case name. Set the optional subtitle below the name in secondary ink. Reserve a fixed row for status and a separate detail line only where the story uses them. | Measure the longest state for that node once. Grow its height before packing. No movement when “Done” becomes “Waiting”. |
| Route | A directional terminal marks the destination. A story adds a source dot at the sending port. A plain drawing leaves it out and uses a darker resting line. Preserve authored dotted routes even in active states. Give the destination a distinct arrowhead. Leave air at terminals. | Keep labels clear of elbows and arrowheads. Route around unrelated nodes and headings. Use a side channel for an extended return path. |
| Route label | Set a short protocol or action in secondary ink. Knock out the line behind it using the surrounding surface color. | Move the label along an open segment or reserve a larger gap. Never hide it behind a packet. |
| Moving transfer | One filled point per active link and a stronger directional path. Give replies a reversed terminal. | Mask the base arrow during a reply. Leave a static directional cue after arrival. Keep simultaneous sends visually synchronized. A held path remains in heavy ink with an independent lock cue. |
| Caption and index | Pair a visible step number and current caption with a named, ordered list. Mark the selected step by weight and a filled row in the walkthrough. | Wrap long names and captions. Keep controls in one predictable place. Preserve the full index in reading order. |
| Transcript | Each step includes the caption, transfers in words and changes to all node states, owners and details. The poster description also summarizes current states. | Use normal HTML text. Print all entries. Never depend on hover, motion or a color key. |

## Component vocabulary

Start with a quiet rectangle for an unnamed service. Do not infer roles from names such as “Redis”. Use the shape or an explicit `kind`. Keep the surface, type scale and port spacing common across the set.

| Component | Recognizable feature | Example |
| --- | --- | --- |
| Gateway | High-contrast plate for a routing component | API gateway |
| External | Diagonal hatch with a legible label | Payment provider |
| Service | Name on a white, near-square plate in light mode. Retain rounding when explicitly requested. No glyph required. | Orders API |
| Client | Small window outline with a header rule | Billing dashboard |
| Worker | Two offset task sheets, title aligned with peer workers | site-commands |
| Host | Machine face with an open or closed shackle and an ownership line when using locks | m4-mini |
| Status summary | A high-contrast board with named rows for selected neighbors, state marks and a reserved area for its own detail. Align ports to rows where geometry permits. | Foreman daemon or statement queue |
| Queue | Three aligned slots. Never suggest a live depth without data. | Monthly statement queue |
| Store | Cylinder cap on the upper edge, with text below the cap. Teal offset print | Order store |
| Decision | Diamond silhouette with an inset text area and labeled exit paths. Light fill in a plain drawing | Available? |

Use purpose-drawn 16 px glyphs on a common grid with 1.5 px strokes. Keep them optically centered. Status indicators occupy a different position from role glyphs. A role never changes when state changes. Decorative paths stay out of the accessibility tree.

### Offset print

Flat color says what a part does. Print it in the part's own shape, 6 px down and right of its outline, like a color plate that slipped on the press.

| Color | Parts | Legend |
| --- | --- | --- |
| Teal | Stores | keeps data |
| Pink | Queues and workers, plus dotted links that touch one | background work, without waiting |
| Periwinkle | Gateways | routes traffic |
| None | Services, clients, hosts, decisions and external parts | does work, decides, someone else's |

Color comes from the shape or an authored kind, never from a name. A plain drawing fills the part. A story shows only the slipped edge, so amber stays the strongest color on the page, and a waiting part drops its job color. Dark plates also show only the edge.

Draw a legend under the map in the map's own shapes when a drawing has a colored or external part. List only what is present, and wrap to the width of the drawing.

### Author colors

Locked on 23 December 2026 with the [light](https://github.com/steamfield/relay/blob/research-archive/mocks/032/colors.html) and [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/colors-dark.html) mocks. [The plan](Plans/done/theming.md) has the syntax.

- An author's color prints like a job color: it fills the part in a plain drawing and shows only at the edge in a story. Amber stays the strongest color, and a state wins while it lasts.
- It replaces the job color. The part keeps its shape and icon, so a red store still looks like a store.
- A gateway or status board keeps its dark plate. Its color shows at the edge even in a still.
- Only parts without an authored fill count toward the job key. The author's entries start 32 px below the last row, on 30 by 20 px rectangular swatches offset 4 px. They follow the same fill and edge rule as the drawing.
- A group, a sequence box or a `rect` has lines and words on it. Fade its color until links reach 3 to 1 and headings 4.5 to 1: toward the page in light mode, and darker with the same hue in dark mode. No warning, because the color still means the same.
- Any other solid color stays the same in both modes. A team swatch can have two colors. Mix transparent colors with that mode's paper.
- Names need 4.5 to 1 against the fill in a still, the face in a story or the plate on a gateway or board. Use the other mode's ink if the usual ink disappears. Outlines and links need 3 to 1 against paper. Replace a failing authored color only in the mode where it fails.

### What makes the cards feel specific

In rr, give a free host a visibly open lock. On acquisition, close the shackle as the transfer lands and replace “Free” with “Locked by Agent 1”. Keep a heavy ink ownership path back to that caller until release. Separate the stronger traveling signal from the held relationship. Clear the lock strip on the authored release, even if the task finished earlier. Hosts stay free while results travel home. Keep waiting callers visibly associated with the laptop, including in compact mode.

In Foreman, align the daemon’s summary rows with worker cards so readers can scan across one row without tracing every path. When site-commands asks for help, mark the same row and worker together. Give the daemon’s detail slot a distinct inset for the pending question. Pair it with the active sender and message, so an outgoing answer cannot look like an incoming request. On a phone, keep the rows in worker order, with a clear side route for the answer. A change in role, scale or alignment must explain how the system works. A row of seven identical cards fails this review.

Use an ownership indicator for any resource with an authored owner. Separate “who holds it” from “is the work done”. In rr a completed test keeps its closed lock until the last test finishes. In billing, the archive can read “Stored” both before and after release. The summary panel reuses the same row pattern for a worker and an audit service.

For a static graph, use [route emphasis](Language.md#route-emphasis) and composition. Use heavy ink for explicit `==>` links or for a single unbranched solid chain. Never guess which branch matters from length or declaration order. Give a branch room to open, bring related ranks together and align joining paths cleanly. Shapes and glyphs must still separate storage, processing and decisions without the legend or color. Do not inject fictional statuses or decorative traffic to make a plain graph feel finished.

### Transfers that explain the event

Keep stable path labels such as “Yes” separate from message labels such as “Question”. Reserve a clear callout near the receiving port. Attach the label to the moving point only if the full route has room. When labels compete, use keyed route marks and a short ordered list beside the caption. A repeated fan-out label can be shared if every destination is still identifiable.

| Event | In flight | On arrival and on a selected still |
| --- | --- | --- |
| Delivery | Filled point, sender cue and message | Destination terminal, message retained for this step |
| Attention | Outlined point with a small flag | Flag and message beside the receiving end, with wait ink and a text cue |
| Blocked | Travel to the attempted receiver | Stop bar and “Blocked” plus the supplied reason. Keep the actual owner visible. No automatic failure of the receiver. |
| Later hop | Advance the highlighted segment only after the first lands | Keep the order in the caption area with a short numbered path description. Distinguish simultaneous transfers from later hops. |

A running peer can show a short stroke advancing along its status indicator while the clock runs. Keep it subordinate to a moving message. Never invent a percentage, a stream of packets, a retry countdown or live telemetry. Preserve the static Running text and icon when stopped. Pause, selection, print and reduced motion freeze or remove all activity cues.

### More flowchart shapes, link ends and groups

Locked on 23 December 2026 with the [sample](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart.html), [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-dark.html), [shapes and link ends](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-shapes.html) and [groups](https://github.com/steamfield/relay/blob/research-archive/mocks/032/flowchart-groups.html) mocks.

- **Shapes stay plain** unless they mean something Relay already colors. A cylinder keeps data. A cylinder on its side is a queue.
- **Stacked parts** sit up and to the right, because job colors print down and to the right. A link ends at the outermost sheet.
- **A subprocess and an end point** get a second complete outline inside the first. Nothing uses bars at the sides.
- **Link ends** are ordinary ink with no legend entry.
- **A note** is a pale sheet with a folded corner, the same in every type. Its link is dotted with no arrow.
- **A part that opens** says what is inside, "5 messages".
- **Groups inside groups:** only the outermost has the offset ground. Its color counts every part inside, at any depth. In a nested drawing every heading is 14 px, 12 px in and 21 px down. Other drawings keep 13 px headings. The text version puts each inner list under its group. All four levels keep their outline on a phone, 8 px apart. A link to a group ends at its outline.

### State diagrams

Locked on 23 December 2026 with the [order mock](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state.html), and [two things at once](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state-regions.html) with its [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/state-regions-dark.html) version. All of it is built.

- **The current state** prints action blue 6 px out of register, as the current step does in the controls, with a blue outline of 1.75 px, a 9 px dot and the word "Now" in semibold on the line of its name, 48 and 38 px from the right edge. A state with an author's color has that color on its whole face while it is current, with its lettering for "Now" too, or black or white where that would be hard to read. Amber keeps its one meaning, waiting.
- **Room for "Now"** is reserved beside every state's name, so nothing moves.
- **A state** has corners of 14, a 1.25 px line in stroke and its name 16 px from the left. It has no job color, only an author's. One that opens a diagram says what is inside, "4 inside", in a row under its name.
- **Start** is a filled dot 14 px across, **the end** a dot in an 18 px ring, and **a choice** a 30 px diamond in tint. The legend says "starts here", "ends here" and "one or the other", and lists only the marks in use.
- **A state that holds others** is a group. Its ground is always the work color, 9 px off its outline and 6 on a phone. While it is current its outline is action blue at 1.75 px, the regions keep their gray ones, and only the state inside says "Now", so the word always marks the exact place. Without a start inside, nothing in it is current when it's entered, and then "Now" follows its heading.
- **Regions** each get their own complete outline, labeled "Together, 1 of 2" and "Together, 2 of 2", as branches at the same time do in a sequence. Nothing divides them, and they have no ground of their own. The label is 13 px in regular weight, 12 px in and 19 px down. They are stacked when the drawing runs across, so each reads left to right, and stacked on a phone. Each region has its own "Now".
- **A split and a join** are the same short bar across the flow, 6 px thick. It reaches 18 to 22 px past the outer links and never the width of the drawing, so it can't pass for a rule. The legend draws each with three short links, one in and two out for a split and the other way round for a join: "all of them start" and "waits for all of them".
- **A join that is waiting** turns action blue and says "1 of 2 here" after a dot, in room kept for it: under a bar that stands, to the right of one that lies. The states that already left aren't current. The bar is ink again when the join is left.
- **An end that was reached** has a blue ring around its dark dot, and no "Now".
- **The links taken in this step** are action blue at 2.5 px with their words, the one being taken included, and so is a start they left from. The next step returns them to rest. A choice and a split that were passed stay as they are. An arrow into the right or the bottom of a current state stops at the blue behind it, so its head can be seen.
- **Under the caption** is where the order is, "Now: On its way and Invoice due", and then each move in the words of the text version. Between two states the line is empty and keeps its height. No move is called a delivery.
- **On a phone** the drawing is cropped to the step when it's higher than 440 px. What is current isn't dimmed, and a composite state with everything in it in sight keeps its whole outline. The button says "Show all 9 states".
- **Notes** sit above or beside their state, and beside it on a phone where there is room. Otherwise they go below it. A dotted 1.5 px line without ends joins the two. A note on a state that holds others is inside it, under the heading, and needs no line.
- **Without a story** nothing is current, so no room is kept for "Now", and links use the darker resting line.
- **The text version** says each link as a sentence, "Placed goes to Paid: card approved." It says a mark by what it does and never by name: "After Paid (card approved), one or the other: Shipping if in stock, Refunded if sold out." Regions read "Shipping holds two things at once. In the first: On its way, At the door." A note follows its state: "Note: Can be returned for 30 days".

### ER diagrams

Locked on 23 December 2026 with the [order store](https://github.com/steamfield/relay/blob/research-archive/mocks/032/er.html) and [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/er-dark.html) mocks.

- **A table** is a plain part, 230 px wide or up to 300 when its rows need it (wider only when the words at several upright links need the room), with corners of 4 and a 1.25 px line in stroke. Its name is above its fields, 15 px in semibold and 14 px from the left. It shows the store color 6 px out of register, only at its edge, because a table keeps data. The legend says so, as it does under a map. An author's color takes its place and fills the table. Weight, space and columns separate the name from the fields. There are no rules, stripes or cells.
- **A field** is one 22 px row: key marks, the name as written, and the type at the right in secondary ink. A field's name is 13 px in ink, and semibold when it tells records apart. The type is 13 px too. A type that doesn't fit beside its name goes on the next line. Names in a table line up, past the most key marks any of its drawn fields has.
- **Fields with a key mark** lie on a pale plate in storeGround, inset 6 px from the outline, with corners of 2 and no line. Fields that follow each other share one. It stays when an author colors the table, and its text keeps Relay's inks.
- **A long table** draws ten fields and says how many are left, "6 more", in secondary ink where the next name would be. The text version has them all.
- **A table that opens** says what is inside, "2 tables", on its last line, under the fields.
- **Key marks** are small drawn icons, 14 px in stroke, and several can share a row. The legend says "tells them apart" (primary key), "points to another table" (foreign key) and "no two the same" (unique).
- **Each end of a link** has the crow's foot and its words, on a phone too: "one", "one or none", "any number" and "at least one". The words are always there, so the legend doesn't repeat the marks. "Any number" is used because "many" hides that it can be none. The words are 12 px, and start or end on the side nearest the link. The mark takes the last 20 px of the link: two bars for one, a bar and a ring for one or none, three toes and a ring for any number, three toes and a bar for at least one. The toes open toward the table. A parent in Mermaid's own notation has no mark and no words, and the line reaches the table.
- **The author's words** sit in the middle of the link and read down or to the right. When the tables lie the other way, a small arrow beside the words shows which way to read: "goes to ↑".
- **A solid link** is identifying and the legend says "one can't exist without the other". A dashed one says "each can exist alone". The words at the ends stay on both. The legend explains a dashed line only beside a solid one, and only the key marks that are drawn.
- **Linked groups of tables** stand side by side on a wide page when they fit, up to three of them, each with its tables in one column. More groups, or a direction that goes down, put them under each other. The words of a link between two groups stay off both outlines. Classes in namespaces do the same.
- **On a phone** tables stand in one column, 230 px wide. Classes can narrow to 160 px when the words on their links need the room. A link to the next table runs straight down. Others use a lane on the right, and the words at an end go on the side away from the lane.
- **The text version** lists each table with its fields: "email, string, no two the same: Where the receipt goes". A field's comment is only there. Each link is a sentence, "One Customer places any number of Order.", with names as written, because a plural would be a guess. Without words of the author's it "goes with". A solid link adds which table needs the other: "Order line can’t exist without Order."

### Class diagrams

Locked on 23 December 2026 with the [order code](https://github.com/steamfield/relay/blob/research-archive/mocks/032/class.html) and [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/class-dark.html) mocks.

- **A class** uses the same rows as a table. Its methods sit on one pale plate in tint, inset 6 px from the outline, with corners of 2 and no line. The legend says "what it can do". The plate is what separates them from the fields, in place of UML's rules. An author's color changes the class but not the plate, so the text on the plate keeps Relay's inks.
- **An annotation** such as "interface" is the subtitle.
- **Visibility** keeps its mark in front of the name, in semibold secondary ink. One mark in a class moves all its names 15 px to the right, so they line up. The legend explains the ones in use: `+` "anyone can use it", `−` "only for itself", `#` "for itself and its kinds", `~` "for code in the same package".
- **Abstract** is italic, "each kind does it its own way". **Static** is underlined, "one shared by all". Both are in ordinary ink, so an underline doesn't look like a link.
- **A link says what it means,** and the words always read toward the mark at its end:

| Relation | End and line | Words |
| --- | --- | --- |
| Inheritance | Hollow triangle, solid | is a kind of |
| Realization | Hollow triangle, dashed | acts as |
| Composition | Filled diamond, solid | is part of |
| Aggregation | Hollow diamond, solid | belongs to |
| Association | Open arrow, solid | knows about |
| Dependency | Open arrow, dashed | uses |
| Plain link | No end, solid | is linked to |
| Plain dashed link | No end, dashed | is related to |

- **An author's own words** replace those on the link, as "places" does in the mock. Only then does the legend name the mark, drawn with its end on the right so it reads the same way. A link with a mark at both ends has no words from Relay, and the legend names both marks.
- **Marks:** a triangle takes the last 13 px of the link, a diamond 20, and an open arrow is a tip on the end of its line. A hollow mark is filled with paper, so nothing shows through it.
- **A lollipop** is a small round part with its name centered and a plain link. **A note** is the pale sheet of a flowchart. One for a class is joined to it by a dotted 1.5 px line without ends, and a free one stands alone.
- **Cardinality** uses the ER words where they fit: `1`, `0..1`, `*` and `1..*`. Other values stay as written.
- **On a phone** classes follow the ER rules for the column and its lane.
- **The text version** lists each class in sentences: "PaymentMethod, interface. It can: pay(amount), gives Receipt, each kind does it its own way." Fields come after "It has:", and visibility is a word: "private: number, String." A link says the words that are on it, with the number at each end: "At least one OrderLine is part of one Order." One with a mark at both ends and no words is said once each way.

### Sequence diagrams

Locked on 23 December 2026 for [RFC 032](RFCs/032-mermaid.md). The mocks are [checkout mid-play](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-checkout.html), [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-dark.html), [the still](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-still.html), [branches at the same time](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-together.html) and [a long one](https://github.com/steamfield/relay/blob/research-archive/mocks/032/sequence-long.html).

- **Participants** are ordinary parts in a row at the top, each with a line running down. The same rules decide their color, icon and dashed outline as in a flowchart, so a plain service has no icon. A person has one. A tall drawing repeats the row at the bottom.
- **Messages** are horizontal links with the text above the line. A dotted line is a reply, and the legend says so.
- **State** is a label on the participant's line at the row where it changes, with a complete outline. During play the part at the top shows the state too, and the reason appears only on the line. A picture of the whole conversation shows no state there, so its names have no empty line for one. Where names are small, the part turns amber while it waits and its state's mark sits on its lower edge.
- **A wait has no bar or other mark for its length.** The amber label starts it, the part stays amber while it lasts, and the arriving reply ends it. The label then keeps its words and loses its amber, so amber during play always means waiting now. In a still, every waiting label is amber.
- **Blocks** give each branch its own complete outline, with a label in plain words, then the author's text unchanged: "Either Approved", "Or Declined", "Optional · a gift card was used". Nothing divides or brackets them. A block is as wide as the conversation in it, and its branches share that width. On a phone it fills the column.
- **In a still** every outermost branch has the offset ground. A block inside a block has only its outline.
- **The branch that plays** has the offset ground. The others keep a quiet outline and say "· not this time". Their messages, notes, busy bars and end marks fade with them.
- **Branches that run at once** stay stacked, labeled "Together, 1 of 2" and "Together, 2 of 2". Their messages travel together, and a longer branch carries on alone.
- **Arrow ends** keep the author's shape. An open arrow is pink and means "without waiting". A cross is ordinary ink and gets no legend entry, because Mermaid gives it no meaning.
- **A plain bar on a line** means busy, and the legend says so. A line that stops gets a cross at its last message and words, "Printer ends". The arrow of that message stands back from the cross. The names repeated at the bottom leave out a participant whose line has ended, or that a message created.
- **A small circle** marks where a message meets a line with Mermaid's `()`. It gets no legend entry, because Mermaid gives it no meaning.
- **A ground** from `rect` is flat, with no outline or offset. One inside another goes back to paper, so both show.
- **A note** is a flowchart's note at 13 px, on the lines it names.
- **The text version** lists the conversation in order. A branch is a list of its own under its label, and links from the source come last.
- **A group of participants** frames only their names, because a full-height frame would cross every block. Participants of one box stand together, where the first of them is. Staggered names on a phone can't be framed, so the legend lists each box with its members. It does the same for a box whose name is wider than its frame. When the box opens a diagram, its heading includes the count in either place. A small participant that opens one has a 2 px outline and a final line in action blue, 10 px above the bottom, without an opening icon.
- **During a step** each message turns blue as it leaves and stays blue through the step. Earlier steps use ordinary ink. Later messages, notes and state labels are gray from the start, so nothing moves.
- **State labels** start 12 px below delivery. Each has a row of its own, 40 px high for one line. Consecutive labels start 32 px apart. When another state replaces a wait, its words and outline stay in place.
- **On a phone** a step shows only its own rows. The names stay pinned above, and the pinned name carries the state and its reason. A box that opens a diagram keeps its name above them. A button shows every message. Four or five names sit in two staggered rows, with an icon above a name too long to share its line. Six or more sit in one row and scroll sideways with the drawing. There, a message whose other end may be out of sight names it below the arrow, "to Card provider". A state label that can't sit centered on its own line names its participant, "Customer waiting". The legend wraps to the column and doesn't scroll.

### Gantt charts

Locked on 23 December 2026 with the [ten-task plan](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt.html), [dark](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-dark.html), [a long plan](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-long.html), and arriving at [the shop](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-arrive.html), [a story](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-arrive-story.html) and [states](https://github.com/steamfield/relay/blob/research-archive/mocks/032/gantt-arrive-state.html). All of it is built: the drawing, its legend, its text version, the sections that open on a phone, today's line, arriving at a system and the way back.

- **A section** is a group: a full outline, an offset ground and its name inside. Each task has a paper strip on that ground, and the strip leads the eye from the name to the bar. There are no row lines or day lines.
- **Wide:** the name and its dates on the left, the bar on the right, week or month dates along the top. Past 12 tasks the dates repeat at the bottom.
- **Phone:** the name, a line with the dates, then the strip at full width. The line adds ", done" or ", under way", or for a task that hasn't started, what it comes after.
- **Bars:** done is a quiet fill with a check. Under way is a blue outline with blue out of register, like the current state. Not started is a plain outline. Critical has a 3 px outline. A milestone is a filled diamond, "key date" in the legend, centered on its day. A bar is at least 8 px wide, and one too short for its check has it beside the bar.
- **A task that changes a system** says so in blue under its name, "Changes Payments and Card provider →". Parts that aren't on the outermost map also name where they are, "Changes Paid and Refunded in Orders →". The whole row is the link, with the strip and the bar. Pointing at it underlines the "Changes" line and moves nothing, and focus puts a 2 px blue ring around the row. A task whose system can't be reached, and every task in a drawing without a page, says the same in quiet text without the arrow, in the same place. The stack icon stays for a task with a diagram inside it, in front of "2 inside" on a line of its own.
- **Days off** are a pale band in the strips, and are left out under 4 px a day.
- **Today** is a blue line with its name under the dates. An author's marker is a dashed ink line that starts beside its name, or below it when the name spans the line. Both lines pass behind the bars and leave a gap for section headings that reach the strips. On a phone they show only in the strips, so they never cross text.
- **A long plan on a phone** opens the sections with a task under way. Every other section is one line and one bar: "5 tasks, all done, 4 January to 22 February". This starts past 12 tasks. The whole heading opens and closes it, its chevron points down when closed and up when open, and the focus ring goes around the section.
- **The legend** has only the marks in the drawing, in the order done, under way, not started, critical, key date, days off.
- **The text version** starts with the dates of the whole plan, lists the tasks under their sections with their dates, state and what they come after, and ends with the marked days. "Changes Payments" is a link there too. For a part further in it also says where: "Changes Retries, inside Payments, and Orders."
- **Arriving** shows the map with a "Changes" tag on each part, in ink, over the part's top right corner. If the tag would cover a name, an arrowhead or another part, it moves above the part or to its other corner, and then along the part's edges. A tag stays with its part when a story plays or the width changes, and a step on a phone that leaves the part out hides its tag. In a diagram further out, the tag is on the part that leads to the change. A click on a tag opens the part under it. The tag has no legend entry, because it is a word.
- **The way back** is a tinted, fully outlined line above the figure: "Move to the new card provider changes Payments and Card provider, 11 to 22 January", with a button, "Return to Checkout rebuild". The part names in it scroll to their part.
- **What is planned** for a system is under its drawing, tinted and fully outlined like the way back: "Planned: Move to the new card provider, 11 to 22 January". Only the task's name is a link. One that has started says "Under way", one that's done isn't there, and a part without a diagram of its own is named: "Planned for Card provider: …". There are three at most, each on its own line, then "and 4 more in Checkout rebuild". The text version lists only those it leaves out. The words are 14 px in heading, start at the same edge as the caption, and wrap inside the outline. Under a player the outline starts at the left edge, like the controls. A link's target is at least 24 px high, and focus puts a 2 px blue ring around it, after a mouse click too. A name whose plan can't be reached looks like the words around it. It prints below the drawing, or below the caption once a player has run. A system no plan changes has no line.

### Charts

Locked on 25 December 2026. A pie, an XY chart, a mindmap, a timeline and a Git graph are drawn by Relay, with the same outlines, colors out of register and words as a flowchart. The first version had Mermaid draw them in Relay's colors, and they looked like guests.

**All five**

- **The print.** A colored shape is face, then its fill moved down and to the right, then its outline in stroke at 1.25 px. The move is 5 px for a plate, 6 for a pie, 4 for a sample in a key and 3 for a dot. The outline is where the shape is. The color never says a place or an amount.
- **A dark plate** is plate with a plateStroke outline and words in onPlate, and shows its color only at the edge. It marks where a drawing starts: the main branch, the topic in the middle, a year.
- **A track** is a 2 px line in stroke over a 6 px line in its fill, moved 3 px down and right. Its corners have a radius of 12.
- **Fills**, in order. The first three are job colors in a map, but in a chart they only tell one series, slice, branch or section from another:

| | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| Light | gateway | store | later | `#C9E08F` | tint | `#F4A6A0` |
| Dark | `#4D59B8` | store | later | `#4C6420` | `#53655E` | `#8C3A35` |

- **Seven to twelve** are the same six mixed half and half with paper. All twelve hold ink text at 4.5 to 1. Amber isn't used, because it means waiting.
- **Grounds** behind a section follow its fill: workGround, storeGround and laterGround, and for the others the fill mixed with paper, one part in four.
- **Words** are 15 px in semibold for a name, 14 for what belongs to it, 13 for labels and keys, and never under 12. A drawing is made for its column at this size and isn't scaled. When it can't fit, it scrolls.
- **The title** is the figure's heading, in the same place and size as for any other type. It isn't drawn inside the picture.
- **A key** is under the drawing, starts at its left edge, wraps to its width and lists only what is there.
- **An author's color** takes the place of the fill it's given for, moved out of register like Relay's. An outline and a line of Relay's own stay.
- **"See the numbers"** replaces "Read the walkthrough" on a pie and an XY chart, and opens a table with pale rows and no rules. On the other three it says "See it as a list".

**A pie**

- The slices start at the top and go clockwise, in the author's order. All their fills move together under the outlines.
- A share is in the middle of its slice in semibold, without decimals. One that has no room is in the key, after the name and in regular weight, so it doesn't read as part of the name. More than 99% but not all is “over 99%”. A slice under 1% has no wedge.
- The key has a row for each slice, 40 px apart: a sample, the name in semibold, and the value at the right when the author asked for values. It's beside the pie when both fit and below it when they don't.

**An XY chart**

- Bars start at zero unless their author gives a range, because a bar's length is what people compare. Their color ends at the axis, so nothing hangs below zero. A bar for 0 has no height. Bars of several series stand side by side.
- A value is in semibold just past the end of its bar. When a line or a dot is less than 14 px from it, it goes inside the bar. When it has no room there either, and when there are several bar series, it's only in the table.
- A line is a track with a 5 px band and a dot of 5 px at each value, so it shows what was measured.
- The value axis has three to six round numbers, no line and no rules across. Its title is level, above the numbers.
- Names along the bottom are level when they fit side by side, and turned by 45 degrees when they don't.
- The key is there with two series or more.

**A mindmap**

- The topic in the middle is a dark plate. The branches take the fills from the second on, so none has the color at the edge of the middle. A branch's own topic is filled. Everything under it is on face and shows the color only at its edge.
- Links are 1.5 px in stroke with corners of 8, and no arrows, because they mean "belongs to".
- On a wide page branches go to both sides, the first half to the right. When that doesn't fit, all go to the right. On a phone, and when neither fits, topics are a list that steps in 40 px a level, with links down its left side.

**A timeline**

- A period is a dark plate on one 2 px line, which ends in an arrow. Its events are filled plates under it, with an arrow to the first. On a phone time runs down, and events are to the right of their period.
- A section is a group: a full outline, its name and an offset ground. Its periods and events have its fill. Without sections there are no groups, and everything has the first fill, because the color would mean nothing.

**A Git graph**

- A branch is a track in its fill. Its name is a plate where the branch starts, dark for the main branch. A track starts at the commit it leaves and ends at the commit that takes it in, with an arrowhead there. Where two cross, the later branch is in front, in a gap of 6 px on each side.
- A commit is a dot of 9 px in its branch's fill. A merge has a second ring inside it, a highlighted commit is a square, and one that undoes another has a cross.
- A label is level: above its commit on the first row, and below on the others. Labels turn by 45 degrees when they would touch, and the graph runs down when they would still touch or it's wider than its column.
- A tag is a paper label in tint, past the commit's label.
- Down the page, and always on a phone, each commit has a row, 42 px high. Its label is in one column to the right of the tracks, then the name of its branch if it's the first there, then its tags. A merge without a label says "Merge search" in muted.
- The key says "a saved change", "brings a branch in", "a named version", "marked by the author", "undoes a change" and "copied from another branch".

## State grammar

| Semantic value | Visible word and shape | Color role | Persistence |
| --- | --- | --- | --- |
| `idle` | Idle, hollow circle | secondary | Initial state. Static nodes with no state commands omit this row. |
| `running` | Running, solid circle | action | Remains visible while other components wait. |
| `waiting` | Waiting, pause bars | wait | Stable, even when the player itself is paused. Add reason text if supplied. |
| `done` | Done, check | success | Keep the outcome until replaced. Allow a later turn to run again. |
| `failed` | Failed, cross inside a ring | failure | Keep the reason readable through inspection and retry. |

Use the status color on the indicator and word. Waiting alone receives a solid amber surface with dark ink and pause bars. On summary boards fill the waiting row. Keep shape, text and outlines visible even without hue. Keep detail text in normal ink. Group relationships and component roles should survive printing in black and white. A selected route shows where this step travels. It cannot by itself mean success. A keyboard focus ring surrounds the control and remains visually separate from current-step indication.

## Starting tokens

Use semantic variables scoped to the figure, such as `--relay-face` and `--relay-later-line`. Every shape keeps a fixed color, so a file with no stylesheet still reads, and names its token in `data-fill` or `data-stroke`, so a page can follow the mode and the team's palette. A color that isn't in the palette, such as an author's or the side of a block, carries its light and its dark value instead. A plate and a waiting part look the same on a light and a dark page, so their tokens have one value. Default to the preferred color scheme, with explicit light and dark host options. A mode change updates paint only. Custom color tokens inherit within one figure. Text is measured once, for every theme, so a font has to fit those measurements before a theme can offer it. That's why a team can't bring its own.

These are Switchboard's colors, and every approved mock of it uses them. The other themes set some of the ten roles in `src/theme/themes.ts`, and the rest of their palette follows from those. The names are the ones in `src/color/ink.ts`, and [the colors plan](Plans/done/theming.md#one-definition) makes them Tailwind theme tokens. A test compares this table with that file.

| Token | Light | Dark | Usage |
| --- | --- | --- | --- |
| paper | `#FFFFFF` | `#141B19` | Drawing background |
| face | `#FFFFFF` | `#1B2824` | Part face and control background |
| tint | `#E4ECE8` | `#30433C` | Decisions in a plain drawing, notes |
| outside | `#F8FAF9` | `#202E29` | Face of a dashed outside neighbor |
| hatch | `#C6CCC5` | `#3A4742` | Someone else's system |
| ink | `#121816` | `#EDF3F0` | Titles and captions |
| heading | `#3B4843` | `#D4E0DA` | Group headings, message and legend text |
| muted | `#52605B` | `#BAC9C2` | Metadata, calm status text |
| line | `#63726C` | `#96A8A1` | Resting routes in a story and replacement for a faint authored line. Never small text |
| stroke | `#36443E` | `#A9BBB2` | Part outlines, routes in a plain drawing |
| border | `#7B8983` | `#71857C` | Group, block and lifeline outlines |
| plate / onPlate | `#121816` / `#FFFFFF` | the same | Gateway and status board, and the names on them |
| plateMuted | `#D8E1DF` | the same | Metadata and calm status text on a plate |
| plateStroke | `#80948B` | the same | Outline of a plate |
| plateOutside | `#202E29` | the same | Face of a plate that belongs to the diagram around this one |
| plateHatch | `#3A4742` | the same | Hatching on a plate |
| plateAction / plateDone / plateFailed / plateWaiting | `#95BAFF` / `#77D7B3` / `#FF9D9B` / `#F4B740` | the same | Running, completed, failed and waiting work on a plate |
| row | `#1E2A33` | the same | Row of a status board |
| waiting / onWaiting | `#F4B740` / `#121816` | the same | Waiting part or row, and the names and marks on it |
| waitingMuted | `#402D0B` | the same | Metadata on a waiting part |
| waitingStroke | `#36443E` | the same | Outline of a waiting part |
| waitingHatch | `#C6CCC5` | the same | Hatching on a waiting part |
| attention | `#915400` | `#FFD477` | The word and mark for a wait on an ordinary surface |
| action | `#2254B5` | `#95BAFF` | Running, transfer, selection and focus |
| done | `#12694F` | `#77D7B3` | Completed work |
| failed | `#B13833` | `#FF9D9B` | Failed work |
| store / storeGround | `#8FDFE6` / `#E0F5F7` | `#1D6B74` / `#17363A` | Offset print on stores, and on groups of them |
| gateway / workGround | `#8B9DFF` / `#E6E9FF` | `#7482F0` / `#22294A` | Offset print on gateways. The ground is the default for groups and sequence blocks |
| later / laterGround | `#FFB0D5` / `#FFE9F3` | `#8C3768` / `#3A2233` | Offset print on queues and workers, and on groups of them |
| laterLine | `#A62A70` | `#FF9CCB` | Links marked "without waiting" |
| storeInk / storeMuted / storeAction | `#121816` / `#2F3B37` / `#1B4391` | `#EDF3F0` / `#D5E0DB` / `#D3E2FF` | Names, quiet text and action text printed on the store color |
| laterInk / laterMuted / laterAction | `#121816` / `#2F3B37` / `#1B4391` | `#EDF3F0` / `#D5E0DB` / `#D3E2FF` | The same, on the color of queues and workers |
| markRed | `#F4A6A0` | the same | Ready-made author color, `:::red` |
| markGreen | `#C9E08F` | the same | Ready-made author color, `:::green` |

Measure text against its actual surface, including the reversed board, amber plate, dark mode and hatching. Recheck actual composited pairs after any tint, opacity or host override. Aim for 4.5 to 1 for all text, 3 to 1 for essential non-text cues and clearly visible focus. See W3C guidance on [text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).

### Type and spacing

Use a humanist sans with open counters for names and captions. Use monospace only for identifiers. Start the integrated review with system type using [conservative measurements](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md). Compare Atkinson Hyperlegible Next at equal effective size. Judge word shape, dense ranks, quiet space around short names and the distinction between `I`, `l`, `1`, `0` and `O`. A technically safe fit can still fail the rr and Foreman comparison. Never compress a fallback to fit the original advances. Check the glyphs in `m1-linux`, `m4-mini` and `site-e2e`. Use tabular numerals for changing numbers.

| Token | Initial value in CSS px |
| --- | --- |
| Caption | 16 / 24, medium |
| Component name | 15 / 20, semibold |
| Group heading and controls | 14 / 20, medium |
| Status, detail and route label | 13 / 18, regular to medium |
| Spacing | 4, 8, 12, 16, 24, 32, 48 |
| Node padding and corner radius | 12 inset, 4 radius by default |
| Group inset and title clearance | 16 inset, 12 below heading |
| Route stroke and clearance | 1.5 resting, 2 for static emphasis, 3 for active ownership, 8 from unrelated content |
| Packet and terminal | 7 diameter, 8 long arrowhead |
| Control target and focus | 44 by 44 minimum target, 2 outline with 3 offset |

## Layout rules

Measure the **container**. At 1120 px, favor the authored direction, common port alignments and even gaps. On rr, keep the four processes together and the three hosts in one ordered column. On Foreman, the daemon sits between Claude and the delegates. Align corresponding names, indicators and task details across peers.

Use 16 px port pitch and 12 px route lanes as starting points. Increase the source stub to fit a callout. Test crossing reduction and grouped routing with the [platform](Examples/platform.md). Split ranks before forcing names into fragments. Place a store near its single writer when space allows. Keep independent transfers traceable.

**Compact stories.** Below 480 px of container width, start with the participants in the current step and the holders needed to explain it. Preserve essential offscreen facts in the caption or a short summary. Name any continuing peers. Indicate how many parts are shown and provide Show full map and a way back. Preserve focus, playback position and step on switch. Keep the selected neighborhood stable through every phase of a step. Use the full graph when it already fits.

**Nested diagrams.** Show an offset stack with a visible count of internal parts. Make the entire plate or group heading operable. Under the pointer one more sheet in the action color slips out from under the part, in the part's own shape and 4 px past its color or side. It lies under the links, and the part itself doesn't move or change color. A group's heading and the "2 inside" of a task in a plan get an underline instead. Focus puts a 2 px ring around the part. Use a path, Back and a synchronized, collapsible outline. Put dashed outside neighbors at the boundary. On a phone, fit [both interiors](https://github.com/steamfield/relay/blob/research-archive/mocks/11-visual-languages.html#inside) in the column with no horizontal scrolling. Try a vertical main route with secondary nodes beside it. Keep the outline accessible for the dense root. Move the entire drawing toward the selected component, keeping its edges and neighbors attached. Clear the label as the interior resolves at the same focal point. Reverse the camera on return. Keep the path and controls at reading size. Avoid a floating panel or a second border. Use the [Phase 2.1 recording](https://github.com/steamfield/relay/blob/research-archive/evidence/009/motion.mp4) as the motion reference pending QA. Switch instantly with reduced motion. Follow the [navigation contract](specs/2026-12-14-nested-diagrams.md).

**Keep controls within reach on tall diagrams.** A phone reader following the bottom worker must be able to pause without scrolling back to the top. Test a compact control strip that stays within the figure while it is in view, reserves space and never covers labels or captures page scrolling. Keep the current step title visible beside it. Returning to a named step should take one selection, without playing through earlier events.

**Measure phone content after margins.** The [reference page](https://github.com/steamfield/relay/blob/research-archive/evidence/phone/README.md) gives a 360 px viewport a 328 px article slot and a 320 px viewport a 288 px slot. Subtract internal padding again before placing labels. Keep the 12 px minimum after all SVG transforms. Test the same widths inside an editor pane.

**Check the first still at phone size.** With the figure at the top of a 360 by 640 px viewport, a reader must identify the holder, waiting callers and their location without scrolling or playing. Test inside the actual page margins. When the full drawing cannot fit, show the selected caption and a compact state summary derived from the settled snapshot. This must work even at `busy`, where no packet is moving. Keep this summary in the server-rendered version.

**Keep cause and effect together.** Test a 360 by 640 px viewport with the origin above the fold and destination below it, then reverse the direction. Where both endpoints do not fit, keep a compact, figure-bound summary in view. It names sender, message, receiver and current outcome. Preserve each hop's result in order until the next step. Allow the reader to inspect the complete step without scrolling after a moving point. For simultaneous transfers, group identical sends and name every recipient. If the summary would obscure the map, switch to a reflowing step view with the map available above. Never force page scrolling or reduce type to fit.

At 360 px, keep a plain drawing in its authored direction when it fits, otherwise turn it downward with branches side by side. For a story, or when neither fits, rearrange the ranks vertically and give long routes a side channel. Preserve logical order and arrow direction. A compact group can stack its members. Use the full column for a long name before wrapping it. At 720 px choose the widest arrangement meeting the same type and clearance floors. Avoid a fixed viewport breakpoint that fails in a narrow article on a large monitor.

Never solve a collision by shrinking meaningful text below 12 rendered CSS px, silently clipping it or replacing the only copy with an ellipsis. Wrap words, then break long identifiers at grapheme boundaries. Increase height. If a general graph still cannot fit, offer a labeled, keyboard-scrollable drawing region and a reflowing text equivalent. The three reference cases must fit at 360 px without horizontal scrolling. No page-level overflow at 320 px or 200% zoom.

## Motion and controls

Playback follows [the language timing](Language.md). When rendering stalls, let the illustration slow down instead of skipping the delivery. The [playback policy](Architecture.md#reuse-the-shared-clock-where-it-fits) limits automatic frame advances while keeping direct selection exact. A transfer covers the same fraction of its path as its elapsed travel time, even around a bend. The source port and outgoing stroke mark departure. The packet leads the eye toward a receiving port. On the settled frame, the destination's new value and any matching board row must read as one event. Arrival applies any authored changes, removes the moving point and keeps the direction visible. Preserve terminal direction on the selected still. When several paths share a source, separate the ports so the reader can count the destinations.

On the initial poster show “Preview” with the step number and “Play from start”. The action explicitly returns to the opening state. On manual pause or selection, label it “Continue”. Offer Replay for a deliberate restart. Keep one quiet strip with the current caption, position, playback, Previous and Next. Label navigation to the parent separately from step controls. One Walkthrough disclosure holds the state summary, ordered transfers, named steps and transcript. Opening pauses motion. Closing never resumes automatically. Expand the text by default without scripts, in print and under reduced motion.

Draw playback as a small diagram of the story. Each step is an outlined part with a link into it. While a step plays, a message travels along its link, and the step reached last prints action blue out of register. Dragging a link moves through that step. A visually hidden slider keeps the same control for the keyboard and screen readers. Keep job colors out of the controls, because the legend gives them a meaning.

Pause freezes every moving mark. Show progress in words such as “Step 3 of 6”. A named step plays from the first departure through the final arrival, then holds the outcome. Replay it on repeated activation. Interrupt it on a new selection. Finish the arrival accent while the playhead stays fixed. For a step without travel, emphasize the changed status in place. Keep scrubbing and individual delivery inspection instant. Under reduced motion show the poster, instant step navigation and complete transcript. Hide continuous playback controls. A change to reduced motion settles the current step and stops playback. Returning to full motion requires an explicit playback action. A visible Pause control is required for automatic playback. See [W3C guidance on pausing motion](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html).

Use native buttons with text labels, logical Tab order and Enter or Space activation. Keep one primary button as its label changes from Play to Pause, Continue or Replay. Update its accessible name in place. Preserve keyboard focus through completion without pulling focus back from a reader exploring the diagram. If reduced motion removes the focused button, move focus to the current step control. Mark the selected entry with `aria-current="step"`. Announce user-selected steps politely once. Automatic playback must never stream changing captions into a screen reader. In forced colors, preserve paths, state shapes and outlines with system colors.

### Following connections

A drawing with thirty links can't show all of them clearly at once, so a still flowchart lets a reader take one part at a time. Selecting a part keeps it, its links and the parts at their other ends at full strength, and fades the rest to 0.24, the same as in a step. The link the reader came along is in the action color. Below the drawing, From and To list each connected part with the words on its link.

The list sticks to the bottom of the window with a full border, over the paper color. It takes at most 40% of the height, or of the pane that holds the drawing, so the selected part stays in sight above it. Clear beside the part’s name ends it, as Escape and a click on empty space do. The drawing never moves to make room. From 8 links, “Follow a connection” waits under the drawing for readers who wouldn't think to click, and the page keeps its room from the start. A part that opens keeps its button. A story has its own way through, so it doesn't offer this.

## Reader, Playground and editor contexts

The drawing and its playback controls stay consistent across [hosts](Apps.md). In an article align the figure with the text column. Keep file and export actions outside the reading flow. In Playground put source controls with the editor and export actions beside the preview. Keep Copy Markdown and Download SVG directly discoverable. **Edit parts** opens a row of fields between the preview's bar and the drawing, in Playground's own controls, and names parts as the drawing does. State the selected export step in words. In VS Code respect native editor shortcuts and focus styling. Do not duplicate global editor toolbars in the drawing.

While Relay's code arrives, a mark stands where the first drawing will be: Relay's own part passes its pink plate along a link to a second part. The published page holds it, so it shows before any script. It appears after 150 ms, stays put when the editor arrives beside it, and fades out in 150 ms once there is a drawing or an error. With reduced motion it stands still. Later drawings replace the one on screen without it.

Use the actual preview width to choose geometry. A 360 px pane inside a large monitor follows the same compact rules as a phone. Switch to separate Source and Preview views when two panes would compromise either. Preserve cursor, scroll and selected step. Announce completion or an error once, without narrating every keystroke.

A stale diagram has a visible “Previous version” label and disabled export actions. State the line, issue and repair near the source. Keep the visual result stationary during corrections. On a successful edit remove the warning and retain a valid selection. An invalid first render must still show the exact source and a way to fix it.

## Design acceptance

Show each poster for five seconds with controls hidden. Ask a reviewer to identify the blocked component and the active peers. Then turn off color. Ask them to trace the reply and distinguish the failed audit service from the waiting receipt service in the failure variant. During playback check that the stable nodes, captions and controls stay anchored. Change a compact neighborhood only at a step boundary. Review the same tests in a narrow article, with long labels, keyboard focus, print and reduced motion. Use [Plan 01](Plans/01-design/01-claude-mocks.md) for the exact handoff.

## Switchboard handoff

Use the [active references](https://github.com/steamfield/relay/blob/research-archive/mocks/README.md) for visual comparison. The [platform target](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/languages/platform-switchboard-1120.png) sets the composition standard. The [working mock](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/figures/platform-plain-1120-light.png) exposes layout issues. Follow the [review notes](https://github.com/steamfield/relay/blob/research-archive/mocks/REVIEW.md) when they differ. The hand-built examples show visual intent. They grant no exception to the layout, language or accessibility requirements.

Use regular-width humanist sans for names and secondary text. Reserve code type for identifiers. Seravek stands in for the type choice in the mocks. Confirm font licensing, fallback metrics, dark surfaces, color contrast and actual motion in [02](Plans/02-static/02-feasibility.md). The contract excludes decorative pills, all-caps tracking, condensed type, single-sided borders and divider bars.
