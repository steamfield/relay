# The relay command

Run `npx -y @steamfield/relay check <file>` with Node 24 or newer. Replace `<file>` with a Markdown file. You can run it without installing Relay first.

## Check a file

Save this as `parcel.md` in an empty folder.

````markdown
```mermaid
flowchart LR
  shop[Shop] --> courier[Courier]
```
````

```sh
npx -y @steamfield/relay check parcel.md
```

```text
parcel.md: 1 diagram, 2 parts, checked for a 1088 px column

  line 1   2 parts   404 x 72   phone 232 x 72 of 328
```

Relay checks ordinary Mermaid of [all eleven types](author-guide.md). Add `%%@relay 1` for steps, named views and other `%%@` lines. Without any `%%@` lines, even a syntax error is a warning. Relay skips types it doesn't recognize, such as `journey`.

Save this second file as `shop.md`. It names two views so you can open Orders to see what happens inside.

````markdown
# Shop

```mermaid
flowchart LR
  web[Website] --> orders[Orders] --> store[(Order store)]

  %%@relay 1
  %%@view shop "Online shop"
```

```mermaid
sequenceDiagram
  %%@relay 1
  %%@view shop.orders
  web->>orders: Place order
  orders->>store: Save it
```
````

```sh
npx -y @steamfield/relay check shop.md
```

```text
shop.md: 2 diagrams, 3 parts, checked for a 1088 px column

  shop            3 parts               640 x 94    phone 163 x 269 of 328
    shop.orders   0 parts, 2 messages   720 x 196   phone 328 x 178 of 328
```

Each line is a diagram with its size on a wide page and on a phone, where 328 pixels across fit. `shop.orders` has no parts of its own, because all three belong to the drawing around it.

Errors and warnings come after the list. Save this as `late.md`. Its last line misspells `courier`:

````markdown
```mermaid
flowchart LR
  shop[Shop] --> courier[Courier]

  %%@relay 1
  %%@step hand "The shop hands over the parcel"
  %%@send shop -> curier
```
````

```sh
npx -y @steamfield/relay check late.md
```

```text
late.md: Review the marked errors before publishing.

late.md:7 error E_REFERENCE Unknown node curier.
  Use one of: shop, courier.
```

Change `curier` to `courier` on line 7 and run the check again.

## Check a repository

Give the command several paths to check them together. For a continuous integration (CI) job, add `--strict` to fail on warnings too.

```sh
npx -y @steamfield/relay check shop.md parcel.md --strict
```

```text
2 files, 3 diagrams, 0 errors, 0 warnings.
```

Replace the two names with `.` for the current folder or `"docs/**/*.md"` for files under `docs`. Quote the pattern so Relay expands it. Folders and patterns include `.md` and `.markdown` files in subfolders. Relay skips hidden entries and `node_modules` and checks each path once. It lists problems first, then totals.

| Exit code | What happened |
| --- | --- |
| 0 | The check passed. Without `--strict`, warnings alone pass even if Relay couldn't draw the only diagram. |
| 1 | There was an error, no recognized diagram in the selection, or a warning with `--strict`. In a batch, Relay reports unreadable files and continues checking the others. |
| 2 | Relay couldn't run the check. A missing path or a pattern that matches nothing stops the whole run before any checks. An unreadable file named on its own also gives 2. |

With `check --json`, read `passed` to see whether the check passed, including `--strict`. The field `ok` says Relay produced a report. The field `valid` allows warnings, so a strict check can have `valid: true` and `passed: false`. If a folder contains only prose, Relay explains why the check failed once, alongside the totals.

Use `-` alone in place of a file to read standard input with `check`, `sheet`, `link`, `open`, `rename`, `extract` or `add`. The last three then print the edited Markdown instead of saving it.

For `check` and `sheet`, `--width 720` sets the column width in pixels. Use a whole number from 480 to 1088. The default is 1088. Add `--json` for one JSON object, `--help` (`-h`) for help or `--version` (`-v`) for the version.

## Preview and save

```sh
npx -y @steamfield/relay preview shop.md --no-open
```

```text
http://127.0.0.1:4321/#preview/EXAMPLE-TOKEN
```

Open the address your terminal prints. The port and token above are examples. Leave out `--no-open` to open the browser automatically. Use `--port 4321` to choose a free port from 1 to 65535. Press Ctrl-C in the terminal to stop the preview.

Change Website in the browser and watch the drawing update. Press Ctrl-S or Command-S to save to `shop.md`. Change it back and save again to follow the examples below.

If an agent edits the file on disk, the page follows along. If you both made changes, Relay stops the save. Choose **View disk version** to read the other copy without changing your draft. **Take the file's** replaces your draft immediately. **Keep mine** keeps your draft in the browser. The next save replaces the whole file on disk with that draft. If the file disappears, use **Copy text** to keep your work.

You can pass several files, folders or quoted patterns and pick a file on the page. Relay selects up to 200 files at startup. Folders and patterns select files with diagrams. Name a file directly to start without a diagram. **Copy reference** gives you a reference to the view on screen.

Keep the address private. The server listens only on this computer. It requires the token after `#` for file access, rejects requests from other websites and lets the preview read and save only the selected files.

## Look at the drawings

```sh
npx -y @steamfield/relay sheet shop.md --out drawings --png
```

```text
shop.md: 2 diagrams, 3 parts, checked for a 1088 px column

  shop            3 parts               640 x 94    phone 163 x 269 of 328
    shop.orders   0 parts, 2 messages   720 x 196   phone 328 x 178 of 328

drawings/index.html
drawings/shop.png
drawings/shop.orders.png
```

`index.html` has every diagram in the file on one page. `--phone` draws them as a phone shows them, and `--mode dark` uses the dark colors. The default is `--mode light`. `--theme press` draws them in another look, also with `preview`. [Pick a theme](themes.md) has the five names.

If you ask for `--png` and Relay has no drawings to save, it writes the HTML report and exits with code 1. Any PNGs already in the folder are unchanged. With `--json`, `passed` matches the exit status just as it does for `check`. The field `pngRequested` tells you whether you asked for pictures and `pictures` lists the ones written by this run. If you asked for pictures and there were no drawings, `pngMessage` explains why the list is empty.

The pictures need Chrome or Edge. If yours is somewhere unusual, set `CHROME_PATH` to it, or leave out `--png` to get only the page. Nobody has tried the pictures on Windows yet.

## Rename a part

```sh
npx -y @steamfield/relay rename shop.md shop.orders purchases
```

```text
Renamed shop.orders to purchases in 4 places.
```

For a diagram without a `%%@view` line, use `diagram` as the path. For example, `npx -y @steamfield/relay rename parcel.md diagram.shop store` changes the ID of Shop in the first example.

If two diagrams have the same path, add `--line 3` for the one whose fence starts on line 3. The first name is the path of the diagram, a dot and the part's ID. The ID changes in links, commands, view paths and connected diagrams. Labels and captions stay as you wrote them. If the new ID is taken, or one of those diagrams has an error, Relay says why and leaves the file alone.

## Split a crowded diagram

`extract` moves parts of a flowchart into a diagram of their own, inside one new part. Save this as `parcels.md`.

````markdown
```mermaid
flowchart LR
  shop[Shop] --> pack[Packing]
  pack --> label[Labels]
  label --> van[Van]
  van -->|Delivered| shop

  %%@relay 1
  %%@view parcels "Parcels"
```
````

```sh
npx -y @steamfield/relay extract parcels.md parcels --parts pack,label --id depot --label Depot
```

```text
Moved 2 parts into parcels.depot.
shop → pack is now shop → depot.
label → van is now depot → van.
```

The first name after the file is the diagram's path. `--parts` takes IDs of parts or groups, `--id` is the new part's ID and `--label` its name. Without `--label`, a group you move on its own gives its title, and anything else uses the ID. Relay lists each link that now crosses into the new diagram. If anything else would change, it says what is in the way and leaves the file alone. [Draw a large system](large-systems.md#split-a-drawing-that-is-already-crowded) says which parts to choose.

## Put a diagram inside a part

`add` writes a small diagram inside a part, for you to finish. `--type` is `flowchart`, `sequence`, `state`, `er` or `class`.

```sh
npx -y @steamfield/relay add parcels.md parcels.van --type sequence
```

```text
Added parcels.van on line 14. Replace “What happens first?” on line 21.
```

A flowchart and a sequence start with the parts it's linked to. Name the ones you want with `--neighbors shop`, or leave them all out with `--neighbors none`.

## Share a link

```sh
npx -y @steamfield/relay link shop.md
```

This prints a [Playground](https://relay.steamfield.io/playground/) address that holds the file's diagrams. `open` does the same and opens it in your browser. Nothing is uploaded, because the diagrams are in the part of the address after `#`, which a browser doesn't send. Anyone who has the link can read them, along with any comments inside the fences. Relay leaves out the surrounding prose and warns when it skips an ordinary diagram it can't draw. It needs at least one drawing and no errors in marked fences.

To open the link on one view, add `--view shop.purchases`, or `--view "line 3"` for the diagram whose fence starts on line 3. Add `--step` and a step's ID to stop its story there.

If you host your own Playground, set `RELAY_PLAYGROUND_URL` to its address.

## Read the guide in a terminal

Print the [author guide](author-guide.md) (the default topic is `author`) or the [guide to large systems](large-systems.md).

```sh
npx -y @steamfield/relay guide
npx -y @steamfield/relay guide systems
```

For `skill install` and `mcp`, see [Use Relay with a coding agent](agents.md).
