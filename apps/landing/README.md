# Relay landing page

An Astro site styled with Tailwind and animated with GSAP. Every diagram on it is Relay itself, compiled from a Markdown file at build time. [RFC 030](../../RFCs/030-landing.md) says what the page has to do.

```sh
npm ci && npm run build:web     # in the repository root, once
npm ci && npm run dev           # here
npm run verify                  # types, lint, unit tests, build, browser tests
```

| Folder | Holds |
| --- | --- |
| `src/sections/<name>` | One section of the page: its markup, copy and script. |
| `src/demo` | What any self-playing diagram needs: when it may play, how a script drives it, and how the reader takes over. |
| `src/motion` | GSAP loading and the shared entrance. Nothing here loads under reduced motion. |
| `src/diagrams` | The example systems, the component that publishes them, and what reads their source and drawings. |
| `src/dom` | Finding elements and watching their width, for every section. |
| `src/styles` | Tailwind's theme and utilities, and the few rules that reach inside Relay's own markup. |

## Tests

Pure logic is tested beside the code in `*.test.ts`. What a visitor sees is tested against the built page in `e2e`, one spec per topic, with helpers in `e2e/support`. Import `test` from `e2e/support/test`: it fails any page that logs an error.

Demos play on the real clock, so a case that watches one to its end takes about 20 seconds. Assert on an earlier moment when that proves the same thing. Tag a case `@desktop` when touch and a narrow screen can't change its result.
