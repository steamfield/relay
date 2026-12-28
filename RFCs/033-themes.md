# 033 Themes

**Status:** built, 28 December 2026, as part of 0.2.0. Delivery: [Plans/themes.md](../Plans/done/themes.md). The owner picked four themes: Blueprint, Press, Transit and Blocks. The text below is the proposal as it was [reviewed against the code](#what-the-review-changed), before anything was built. The mocks are in [mocks/033](../mocks/033/index.html).

## The problem

Every Relay drawing looks like Relay. A team can set [ten color roles](../docs/colors.md), but the thin outlines, the offset print, the small corners and the system font stay. A company with a strong style of its own gets its colors on our drawing.

Riley asked for themes that change the look and feel, not only the colors, and for users to be able to pick one or make their own.

[RFC 032](032-mermaid.md#not-doing) ruled out named themes and custom fonts. That was right while the drawing code was being written for eleven diagram types. This RFC replaces those two lines of it. Copying Mermaid's own themes stays out.

## The mocks

![One diagram in today's look and five themes](../mocks/033/pictures/index.png)

| Theme | How it draws | Where the job's color goes | Font |
| --- | --- | --- | --- |
| Switchboard, today's look | Thin outlines, small corners | Printed 6 px out of register | System |
| [Blueprint](../mocks/033/pictures/blueprint.png) | Hairlines that run past square corners, on a faint grid | A second line inside the outline | System |
| [Press](../mocks/033/pictures/press.png) | Heavy black lines, square corners | Halftone dots | Bitter |
| [Transit](../mocks/033/pictures/transit.png) | Thick links with wide bends | The outline itself | System |
| [Blocks](../mocks/033/pictures/blocks.png) | Solid pieces with a visible side | The side | Rubik |

A fifth mock, [Sketch](../mocks/033/pictures/sketch.png), was drawn by hand in Shantell Sans. The owner didn't pick it, so nothing below plans for it.

Each page has a story, a plain drawing with a group, a sequence, a chart and a set of shapes that have to stay different, in light and dark. Relay laid them out and drew them, and [a script](../mocks/033/restyle.js) then changed the shapes in the finished SVG. So positions, words and colors are real. The way they are restyled isn't how Relay would do it. Rebuild them with `npm run build && node mocks/033/build.mjs`.

They don't show state, ER, class or Gantt diagrams, pies, mindmaps, timelines, Git graphs, groups inside groups, a part that opens or is held, an author's own colors, playing, or a crowded phone drawing. A theme needs all of those before it's approved.

## Decisions

### 1. A theme never moves anything

Every part, link and word stays where it is when the theme changes. The same prepared diagram can be drawn in any theme, nothing is laid out again, and there is one set of layouts to test.

That needs two limits.

**Fonts fit in the room Relay already keeps.** Relay sizes parts for the widest system font a reader might have. We measured the 547 texts in the diagrams of our docs, examples and site ([fonts.mjs](../mocks/033/fonts.mjs)):

| Font | Texts wider than their room | Typical width, of the room |
| --- | --- | --- |
| Bitter | 1 of 547, by less than 1% | 92% regular, 84% bold |
| Rubik | None | 92% regular, 87% bold |

Both work. In each, a few letters are wider than their room, such as `I` in Bitter and `J` in Rubik, and other letters make up for it. So the test for a font uses whole texts, including awkward ones such as `JOB_ID_2024`, and allows no more than the padding of a part. If a font doesn't load, the reader gets the system font and the words still fit.

**Shapes stay in the room around them.** Today's print goes only down and to the right, by 6 px on a part and 9 on a group, and the layout leaves room for it on those sides.

| | Limit |
| --- | --- |
| Below and to the right | 6 px on a part, 9 on a group, as now |
| Above and to the left | Half the outline's own width, and at most 3 px for a detail such as Blueprint's corner lines. The mock has 6 and 9, which would cross the next outline where groups on a phone are 8 px apart |
| Width of a link | Links are usually 12 to 16 px apart, but 8 in a tight drawing and 5 on a crowded phone. A theme's links get thinner in such a drawing, down to today's 1.5 px, so there's always a gap between two of them |
| Arrowheads | 12 px long, which is the room before a link's first turn. Today's are 8 |

The cost of all this is that a narrow font leaves extra space, and that a theme can't have large type or roomy parts.

### 2. A theme never changes what a drawing says

Someone who learns to read one theme can read them all. These stay the same in every theme:

- The shape of a part. A cylinder keeps data. A framed part, a rounded part and a pill can all still be told apart from a plain one and from each other.
- A dashed outline and hatching mean it belongs to someone else.
- Amber is waiting, and in a story it's the strongest color on the page. A story shows the job's color only at an edge.
- How heavy a line is, compared with the others. A heavier outline means the part opens, a heavier one still that it's held, and in a plan that a task is critical. Links have four weights: at rest, main path, active and held.
- A dotted link and each kind of arrow.
- The legend is drawn by the same code as the drawing, so its samples always match.

Blueprint strains this. It marks a job with a second line, and Mermaid's `[[ ]]` part and an end point already have one. The mock shows they can be told apart when the part has no job. A framed part with a job needs an answer before Blueprint is built. Blueprint's grid also goes against [DESIGN.md](../DESIGN.md#what-the-reader-should-notice), which rules out background grids. That rule would then be about Switchboard.

An author's colors and a part's state have to land somewhere in each theme too:

| Print | The job's color, or the author's `fill` | The author's `stroke` | The current part |
| --- | --- | --- | --- |
| Offset, halftone | Behind the outline | The outline | The outline and the print, in the action color |
| Inline | The second line | The outer line | Both lines |
| Outline | The outline. An author's `fill` also tints the face | The outline, in place of the job's color | The outline, heavier |
| Side | The side | The rim | The rim and the side |

A waiting part is amber on its face in all of them.

### 3. A theme is a short list of choices

A theme is data, not code or CSS:

```ts
interface Theme {
  colors: Colors                                  // the ten roles, light and dark, as today
  print: 'offset' | 'inline' | 'halftone' | 'outline' | 'side'
  corners: 'square' | 'small' | 'soft'
  line: 'fine' | 'regular' | 'heavy'              // outlines
  links: 'fine' | 'regular' | 'heavy' | 'track'
  paper: 'plain' | 'grid'
  font: 'system' | 'bitter' | 'rubik'
}
```

Details such as Blueprint's corner lines and the tinted faces of Blocks belong to their `print`. `line` and `links` are each a full set of weights, so the order of the weights in decision 2 is kept.

Switchboard and the four themes are five of these. A team makes its own by starting from one:

```js
publish(source, {
  instanceId: 'docs',
  theme: { from: 'press', corners: 'small', colors: { light: { store: '#ffd6a5' } } },
})
```

A team can change `colors`, `corners`, `line`, `links` and `font`. It can't change `print` or `paper`, because we can't look at every combination and those are the ones that go wrong.

Relay checks a theme like any other option and refuses an unknown field. Published pages carry the finished theme and check it again. Nothing in it is a URL, a path or CSS, so a theme can't reach another site.

Teams can't bring their own font at first. We can't promise that a font we haven't measured fits.

### 4. `theme` picks the look, and `mode` picks light or dark

Today `theme` is `'light' | 'dark' | 'auto'`. We rename that option to `mode` and give `theme` to this. It's what people expect the word to mean.

It breaks `publish`, the remark plugin, the reader, `renderSvg`, `renderFigure`, `renderSheet`, the command's `--theme`, the input of the MCP tool and the `data-theme` attribute. The package also has a `theme.css`, which gives Tailwind Relay's colors. Its name would mislead, so it becomes `tailwind.css`.

It's cheap now, because nothing is on npm and nobody uses Relay. [0.1.0 goes out first](../Plans/public-release.md#not-done-yet), from an archive that's already built with the old name. The rename follows in 0.2.0, as a breaking change in its notes.

### 5. The site picks the theme

`theme` goes everywhere `colors` goes: `publish`, the remark plugin, the reader, `renderSvg`, `renderFigure`, the sheet, the `relay` command and a `relay.theme` setting in VS Code. Playground gets a picker. When a site sets both, `colors` wins over the theme's own colors. An author's `classDef` and `style` win over both, as now.

A document can't pick its own theme. The file goes to several places, and each has its own style.

## How it's built

**Drawing.** Most colored shapes in a map already go through `offset()` in [grounds.ts](../src/render/grounds.ts), and many in charts through [print.ts](../src/picture/drawing/print.ts). They become one function that draws a shape in the current theme. Pies, bars and the marks of a Git graph write their own print and have to join it. So does a long Gantt chart on a phone, whose frame and print are in [figure.css](../src/render/figure.css). Corners and line weights are written as numbers in about 20 files in `src/render/`. Those move into the theme first, with Switchboard's values, and no drawing may change by a byte.

**New shades.** The mocks use colors the palette doesn't have, such as the side and the rim in Blocks. That matters because a page on `auto` is drawn once, in light, and the stylesheet swaps each color by its name. A shade without a name would stay light on a dark page. So each print says which shades it adds, and Relay works them out for both modes from the ten roles, as it does for a group's ground now. They get names, travel in the published palette and go through the contrast checks. The palette is a strict list today, so its published form changes.

**Charts.** Relay draws a chart when it prepares the diagram, and the finished shapes travel in the published page. To be drawn in a theme, a chart has to say “a bar, printed in this color” and leave the shapes for later. That changes the published form. The new player has to keep reading the old form, and draws it as Switchboard.

**Text on color.** Relay picks dark or light words against a job's full color. Most themes show less of that color, so the words have to be checked against what the theme really puts behind them. In the first Transit mock, a store's name came out black on dark green for this reason.

**The player.** It redraws the whole SVG on each step, so it needs the theme's drawing code. The limit on what every page loads is 35 KiB compressed, and the script that starts a page is 13 bytes under it. A print can load only on a page that uses it, the way sequence and Gantt drawing do. Reading the theme and choosing what to load can't, and they won't fit in 13 bytes. So phase 1 starts with a trial that measures this. If nothing can be trimmed, the owner decides whether the limit goes up.

**Dots and patterns.** The mock of Press uses SVG patterns and clips, which refer to an ID. A page has two copies of each drawing, and the camera that moves between diagrams strips IDs from its copy. A print either does without them, or their IDs are unique and the camera keeps them.

**Size.** Compressed, the story in the mocks is 2.4 KB in Switchboard, and between 2.3 and 2.6 KB in the four themes. The plain drawing in Press is 79 KB before compression, against 11 KB. A theme may make a drawing at most twice as large as Switchboard's, compressed. Press needs simpler dots to meet that: its plain drawing is 15 KB compressed, against 2 KB. The 256 KiB limit on a chart applies in every theme.

**Fonts.** They are about 35 KB each. A page gets one from a stylesheet in the package, such as `@steamfield/relay/fonts/bitter.css`. Each is under a name of our own, such as `Relay Press`, so a copy on the reader's computer at another size is never used. The package carries their Open Font License. These places block or replace a font today and have to change: `figure.css` and the chart checks, which allow only `system-ui`, and the security policies of Playground, the VS Code preview and [our advice to sites](../docs/limits.md), which need a `font-src`.

An SVG from `renderSvg` names the font and falls back to the system's, because a picture in an `<img>` can't load one. An option to put the font inside the file can come later.

## Phases

| Phase | What someone gets | Done when |
| --- | --- | --- |
| 0. Names | `mode` for light and dark, in 0.2.0 | Every option, the command, the docs and the site use it |
| 1. Room for themes | Nothing new. Switchboard comes from a theme | The trial for the player's size is settled. Then every drawing in the tests is the same, byte for byte, and the bundles are within their limits |
| 2. One theme, everywhere | Press, in every diagram type, playing and still, light and dark, on a phone | A picture of each type is approved, and the checks below pass |
| 3. The others | Blueprint, Transit and Blocks, the Playground picker and the VS Code setting | Each passes the same checks |
| 4. Your own | `theme: { from, … }`, with a guide | A second team style works on the landing page's shop, with no Switchboard left in it |

Phase 2 decides whether the rest is worth it, so it should be a hard one. We recommend Press. It needs a font, dots, new weights and text on partly colored parts, which is most of what can go wrong. Blueprint is easier and would tell us less. Blueprint comes after its question about framed parts is answered, and Transit after links that get thinner in a crowded drawing.

We have no estimates yet. The trial in phase 1 and the first few diagram types of phase 2 will give them.

## Checks for every theme

- Boxes, routes and words are at the same places as in Switchboard.
- In the most crowded phone drawing in the tests, links don't touch each other and arrows meet their parts.
- Words have 4.5 to 1 against what's really behind them, and outlines and links 3 to 1, in both modes.
- In gray, each entry in the legend can still be told from the others.
- Every pair of shapes or line weights that means two things looks like two things.
- An author's `fill` and `stroke` show, and the current part stands out.
- Nothing covers a word, an arrow or another part.
- It's readable with forced colors, in print and with the font missing.
- Stepping forward and back gives the same picture.

## Not doing

- Themes that change sizes, spacing or the layout.
- A team's own CSS, SVG or JavaScript.
- Mermaid's `theme`, such as `forest`, or its `themeCSS`.
- A gallery of themes from other people.
- Themes for the controls around a drawing, beyond their colors and font.

## Question for the owner

**When do we build the themes?** They aren't in the way of the release. We recommend phase 0 in 0.2.0 and the rest after the [ready to market line](../Plans/README.md#open-work-in-order).

The owner chose to build all of them for 0.2.0.

## What the review changed

A reviewer checked the first draft against the code. The direction held. These parts were wrong or missing:

- Links aren't always 12 px apart. The draft allowed 6 px links everywhere, which would have touched on a crowded phone.
- The room around a part is only below it and to its right.
- Line weights carry meaning. The first mocks of Press and Transit drew parts that open and parts that are held alike. The scripts now keep the difference.
- New shades need names, or they stay light on a dark page.
- 0.1.0 goes to npm before 0.2.0, with the old option name.
- Blueprint was the first theme to build, and it was the one that would teach us the least.
- The font numbers came from 156 names. They now come from 547 texts.
