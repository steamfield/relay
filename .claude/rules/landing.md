---
paths:
  - "apps/landing/**"
---

# Landing page

[apps/landing/README.md](../../apps/landing/README.md) says where things go. [DESIGN.md](../../DESIGN.md) says how Relay looks.

- The page must feel like Relay, not like OpenStudio or OpenChart. Its controls are drawn like Relay's own parts.
- No left bars, bottom rules, brackets or dividers as decoration. No eyebrow labels, and no headings that restate the section.
- Write plainly. If a sentence would fit any product, cut it.
- Tailwind utilities first. CSS files are only for markup Relay generates, and inline styles only for measured values.
- GSAP never loads under reduced motion. Everything a demo shows must also be there without scripts.
- Demos hand over to the visitor at the first touch, key or click, and never restart by themselves.
