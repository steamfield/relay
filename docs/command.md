# The relay command

Check the diagrams in a Markdown file, look at them, rename a part or share a link.

The command comes with the [package](getting-started.md#install-it), so run it in the project where you installed that. It reads fences that have a `%%@relay 1` line.

The examples below use this file, `shop.md`:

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

## Check a file

```sh
npx @steamfield/relay check shop.md
```

```text
shop.md: 2 diagrams, 3 parts, checked for a 1088 px column

  shop            3 parts               640 x 94    phone 163 x 269
    shop.orders   0 parts, 2 messages   720 x 196   phone 328 x 178
```

Each line is a diagram with its size on a wide page and on a phone. `shop.orders` has no parts of its own, because all three belong to the drawing around it.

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
npx @steamfield/relay check late.md
```

```text
late.md: Review the marked errors before publishing.

late.md:7 error E_REFERENCE Unknown node curier.
  Use one of: shop, courier.
```

The command exits 1 when the file has an error or no Relay diagram, and 2 when it couldn't run, for example because there's no such file. Add `--strict` to exit 1 on warnings too, which suits a CI job.

If your site's column is narrower than 1088 pixels, pass its width, as in `--width 720`. Relay then warns when a drawing doesn't fit. `--json` prints the same facts as one JSON object.

## Look at the drawings

```sh
npx @steamfield/relay sheet shop.md --out drawings --png
```

```text
shop.md: 2 diagrams, 3 parts, checked for a 1088 px column

  shop            3 parts               640 x 94    phone 163 x 269
    shop.orders   0 parts, 2 messages   720 x 196   phone 328 x 178

drawings/index.html
drawings/shop.png
drawings/shop.orders.png
```

`index.html` has every diagram in the file on one page. `--phone` draws them as a phone shows them, and `--theme dark` uses the dark colors.

The pictures need Chrome or Edge. If yours is somewhere unusual, set `CHROME_PATH` to it, or leave out `--png` to get only the page. Nobody has tried the pictures on Windows yet.

## Rename a part

```sh
npx @steamfield/relay rename shop.md shop.orders purchases
```

```text
Renamed shop.orders to purchases in 4 places.
```

The first name is the path of the diagram, a dot and the part's ID. The ID changes in links, commands, view paths and connected diagrams. Labels and captions stay as you wrote them. If the new ID is taken, or one of those diagrams has an error, Relay says why and leaves the file alone.

## Share a link

```sh
npx @steamfield/relay link shop.md
```

This prints a [Playground](https://relay.steamfield.io/playground/) address that holds the file's diagrams. `open` does the same and opens it in your browser. Nothing is uploaded, because the diagrams are in the part of the address after `#`, which a browser doesn't send. Anyone who has the link can read them, along with any comments inside the fences. The text around the fences is left out.

If you host your own Playground, set `RELAY_PLAYGROUND_URL` to its address.

## Read the guide in a terminal

`npx @steamfield/relay guide` prints [how to write a diagram](author-guide.md), and `npx @steamfield/relay guide systems` prints [how to draw a large system](large-systems.md).
