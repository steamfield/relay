# Relay landing page

An Astro site styled with Tailwind and animated with GSAP. Every diagram on it is Relay itself, compiled from a Markdown file at build time. [RFC 030](../../RFCs/030-landing.md) says what the page has to do.

```sh
npm ci && npm run build:web     # in the repository root, once
npm ci && npm run dev           # here
npm run verify                  # types, lint, unit tests, build, the Worker, browser tests
```

| Folder | Holds |
| --- | --- |
| `src/pages` | The landing page, the 404 page, the docs, and the text files for agents and crawlers. `index.astro` is the order of the sections. |
| `src/layouts` | The document around a page: head, theme and motion gates, header and footer. `DocsLayout` adds the list of pages and the outline. |
| `src/sections/<name>` | One section of the page: its markup, copy and script. |
| `src/components` | Markup the sections share: headings, buttons, the two-way switch, the install command and the logo. `docs/` has what only a docs page uses. |
| `src/docs` | Turns the files in the repository's `docs/` into pages. `pages.ts` is their list and order. A `mermaid` fence becomes an editor over its drawing, and a Markdown file with one in it gets the two actions. |
| `src/analytics` | Page views and four named clicks, without cookies. |
| `src/demo` | What any self-playing diagram needs: when it may play, how a script drives it, the room it holds, and how the reader takes over. |
| `src/motion` | GSAP loading, and the movements more than one section uses. GSAP never loads under reduced motion. |
| `src/code` | The two actions every Relay example has, Copy and Open in Playground, and `CodeExample`, which puts them over a file to read. Never print a diagram's source in a plain `pre`. |
| `src/live` | A file the reader can edit beside its drawing: the editor, with the same two actions over it, the compiler in the browser, and the movement from one drawing to the next. The writing section, the kinds of diagram and the docs' examples use it. |
| `src/agent` | The agent's session: its script, the drawing that follows it, and when it plays. `tests/agent-session.test.mjs` in the root holds its transcript to what the command prints. |
| `src/search` | The docs search: the index the build writes with Pagefind, and the dialog. `npm run dev` writes no index, so search works only in a build. |
| `src/colors` | The colors guide's demo, and the ready palettes the landing page's docs site offers too. They are in `palettes.ts`. |
| `src/themes` | The themes guide's demo, and the names and descriptions of the five themes, which the docs site offers too. They are in `themes.ts`. |
| `src/reader-demo` | The reader guide's demo: a document to edit and Relay's reader under it. |
| `src/diagrams` | The example systems, the component that publishes them, and what reads their source and drawings. |
| `src/dom` | Small helpers for the page itself: finding elements, their width, whether they are in view, reduced motion. |
| `src/styles` | Tailwind's theme, variants and utilities, and the few rules that reach inside Relay's own markup. |
| `public` | Files served as they are: the icon, the picture for shared links, and the Worker's headers and redirects. |
| `scripts` | Copies Playground into the build, and makes the pictures that are kept in the repository. |

The name, the addresses, the headline and the install command are in `src/site.ts`.

Style with utility classes. Relay's stylesheets sit in a cascade layer under the page's own, so a utility wins over them without `!`. A value used twice becomes a token in `global.css`. CSS files are for markup Relay generates, and inline styles for values a script measures.

Relay's colors come from `@steamfield/relay/tailwind.css` as utilities such as `bg-relay-paper`, and code gets them from `src/styles/relay-colors.ts`. Never type one: a unit test finds it. `global.css` adds only the few colors Relay doesn't have. The docs site in the Hosts section has a look of its own, and a visitor can change it. The site takes its paper, ink, lines, corners and font from the same theme and colors as its diagram, so the two can't drift apart. It opens in Relay's own look with the blue palette. `src/sections/hosts/site-colors.ts` puts the page's utilities in those colors.

## Examples

Every example is a Markdown file in `src/diagrams`. `shop.md` has 109 parts in the shop's drawing and the 19 inside it, which the Scale section's copy repeats: `npm run diagrams -- apps/landing/src/diagrams/shop.md` in the root counts them. `checkout-colors.md` is `checkout.md` with a color, its legend and two paragraphs around the diagrams, for the Hosts section, and a unit test holds the two together.

The kinds of diagram are the exception: their short examples are in `src/sections/kinds/kinds.ts`, with the edit the demonstration types into four of them.

`plan.md` is the shop's winter plan, below the shop. Its tasks name parts of `shop.md`, so the Scale section publishes the two as one document, and `plan.md` on its own fails with `E_REFERENCE`. To check both in one go, run this in the root:

```sh
cat apps/landing/src/diagrams/{shop,plan}.md > /tmp/shop-and-plan.md
npm run diagrams -- /tmp/shop-and-plan.md --width 1020
```

Its dates are real ones, so "done" and "under way" go out of date. Set them again before a release, within about eight weeks: ten turn the axis to months and make the bars small. No test depends on the day it is.

The `*.mermaid.svg` files are Mermaid's own drawings, in its default and dark themes. After a change to an example, export its drawings again with `npm run mermaid`. It draws the checkout with the last Mermaid 12, 12.4.1, and the payment with 13.0.0.

A sequence with a story plays with code that flowcharts don't need. `mountDiagram` loads it first, so mounting is asynchronous. If it doesn't arrive, the sequence stays a drawing with its steps in words.

A Gantt chart never plays. It needs code for today's line, and to go from a task to what it changes and back. If that doesn't arrive, its links are ordinary ones.

## The picture for shared links

`public/og.png` is what a post shows when it links to the site. After a change to the headline or to how Relay draws, make it again with `npm run og`. It has a small diagram of its own, in `scripts/og.mjs`, because most feeds show it about 500 px wide.

## Serve and deploy

The site is a Cloudflare Worker that only serves files. `wrangler.jsonc` names the folder and the domain, and `public/_headers` sets caching and security headers. Playground has a stricter policy than the rest.

A push to `main` deploys the site. Cloudflare builds the commit and puts it live about a minute later, and shows the result on the commit as the check "Workers Builds: relay". It doesn't wait for the tests in `library.yml`, so a commit that fails them still goes live. The build's settings are in the Cloudflare dashboard, under the `relay` Worker.

```sh
npm run build && npm run serve  # the build as the Worker serves it, on this machine
npm run test:worker             # its headers, redirects and 404 page
npm run deploy                  # builds Playground and the site, tests the Worker, uploads it
```

Use `deploy` to put the site live without a push. It uploads the files you have, committed or not, and the next push to `main` replaces them. To go back to the version before, run `npx wrangler rollback`, and fix or revert the commit before the next push. Both need a Cloudflare login (`npx wrangler login`).

`PUBLIC_POSTHOG_KEY` turns analytics on. `deploy` sets it, and the site Cloudflare builds has it too. It's a public key that ends up in the page. Without it nothing is loaded or sent, so development, tests and CI stay out of the numbers. Playground and Read never have analytics.

## Tests

Pure logic is tested beside the code in `*.test.ts`. What a visitor sees is tested against the built page in `e2e`, one spec per topic, with helpers in `e2e/support`. Import `test` from `e2e/support/test`: it fails any page that logs an error.

Demos play on the real clock, so a case that watches one to its end takes about 20 seconds. Assert on an earlier moment when that proves the same thing. Tag a case `@desktop` when touch and a narrow screen can't change its result.
