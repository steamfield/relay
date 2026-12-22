# RFC 024 · Release candidate 516076b44fe0

22 December 2026 · Frozen for engineering review and the pilot · [Manifest](artifacts/manifest.json) · [Delivery plan](../../Plans/candidate.md)

The candidate was built from commit `dd7a9fd7349ad56c701995227a716c71096713e2`. A build in the working checkout and one in a clean clone after `npm ci` were identical, file for file.

| File | What it is | SHA-256 starts |
| --- | --- | --- |
| [relay-diagrams-0.1.0-alpha.0.tgz](artifacts/relay-diagrams-0.1.0-alpha.0.tgz) | Library | `bf927103ca2f` |
| [relay-web.zip](artifacts/relay-web.zip) | Playground and Read | `9b36a57fd131` |
| [relay-example-site.zip](artifacts/relay-example-site.zip) | Static example site | `8bb2fbd2051c` |
| [relay-diagrams-0.1.0.vsix](artifacts/relay-diagrams-0.1.0.vsix) | VS Code extension | `46e4b405d55e` |
| [AUTHOR-GUIDE.md](artifacts/AUTHOR-GUIDE.md) | One-page author guide | `6eaded088b11` |
| [INSTALL.md](artifacts/INSTALL.md) | Install, embed, remove and roll back | `1088ccbae503` |

The manifest also holds hashes for the lockfile, the examples, the font measurements, the candidate checks and all of `pilot/`: ballots and their images, recovery pages, task scripts, answer keys and scoring. Changing any of them gives a new candidate ID.

## Verify and try it

```sh
npm ci
npm run candidate:verify -- evidence/024/artifacts
unzip evidence/024/artifacts/relay-web.zip -d /tmp/relay
python3 -m http.server 8080 --bind 127.0.0.1 --directory /tmp/relay
```

To reproduce the build, check out the commit above, run `npm ci`, then `npm run candidate`. The [pilot guide](../../pilot/README.md) explains how to run the sessions.

## Checks

| Check | Result |
| --- | --- |
| `npm run verify` | 472 tests and 3 build tests passed |
| `npm run candidate:check` | 48 passed against the packaged files: clean consumers, exports, types, offline use, content policy, exclusions, and one document carried through Read, Playground, the extension host and a remark build |
| `npm run candidate:desktop` | Passed in Restricted Mode and in a trusted workspace, with network access denied to VS Code: install, preview, nested view, unsaved edit, theme change, export, disable and enable, uninstall. The built-in Markdown preview kept working at every stage |

These ran on macOS 27.2.1 with Node 24.21.0, npm 11.19.0, Playwright 1.63.0, Chromium 153.0.8010.12, WebKit 26.6 and VS Code 1.150.0.

## Design change during assembly

The owner did not find the first plain drawings better than Mermaid or Beautiful Mermaid, and found them slightly harder to follow. Drawings without a story were revised before the freeze. On phones they keep the authored direction or put branches side by side, lines are lighter, and stores and decisions have a light fill. The owner approved the result from the rr comparison at 360 px.

A Codex agent then ranked all six comparisons without knowing which tool drew which, and put Relay first in each. That is one automated opinion. Whether authors prefer Relay is still for RFC 026 to answer.

## Known limitations

- **Labels at desktop width.** Graphs with many labeled links can fail with `E_LAYOUT`. Of 2,500 random graphs with 3 to 8 boxes and many labels, 193 failed. The version before the redesign failed on 817 of the same graphs.
- **Phone width.** When labels do not fit a phone, the drawing is wider and scrolls inside its own region. Decision names longer than about 16 letters split, and "Idempotency keys" splits in the compact Payment client.
- **WebKit.** Replacing a document that is still updating takes about 0.9 s.
- **License.** The project has no license. RFC 027 has to decide one.
- **Extension.** The VSIX is unsigned. The desktop run used built-in dialogs, so the native macOS file picker was not exercised.
- **Platforms.** The desktop run covers macOS only. The candidate checks use Chromium, and an unsupported Node version was simulated.
- **Pilot.** No participant has taken part. Rehearsals by agents never count as results.
- **Review.** The last fixes to layout and scoring were checked by their own tests and by comparing 5,000 random graphs with the earlier layout, not by another reviewer.
- **Not covered here.** Accessibility, performance and the visual review belong to RFC 025.

A new candidate means repeating the checks above. Pilot results count only for the candidate ID they were recorded against.
