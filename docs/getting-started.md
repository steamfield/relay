# Get started

Draw a diagram with Relay, check it and send someone a link to it. It takes about five minutes.

Relay turns the Mermaid diagrams in your Markdown into finished drawings. With a few extra comment lines, a drawing plays what happens step by step, or opens a part to show the diagram inside it.

```mermaid
flowchart LR
  desk[Help desk] --> lab[Repair lab]

  %%@relay 1
  %%@step ask "The help desk asks for a quote"
  %%@send desk -> lab "Quote?"
  %%@state desk waiting "For the lab's quote"
  %%@step quoted "The lab sends its price"
  %%@send lab -> desk "Quote"
  %%@state desk done
```

## Try it in the browser

Open [Playground](https://relay.steamfield.io/playground/) and paste a Mermaid diagram you already have. There's nothing to install, and the diagram stays in your browser.

## Install it

You need Node 24 or newer. The commands below work without installing Relay first. To use the library in code, install it in your project. In a new folder, run `npm init -y` first.

```sh
npm install @steamfield/relay
```

## Draw something

Save this as `checkout.md`:

````markdown
# Checkout

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> db[(Order store)]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@step save "The API saves it"
  %%@send api -> db
```
````

The first two lines in the fence are ordinary Mermaid. The `%%@` lines are for Relay, and other Mermaid viewers skip them as comments. `%%@relay 1` introduces the commands, `%%@step` starts a step with its caption, and `%%@send` moves a message along a link.

## Check it

```sh
npx -y @steamfield/relay check checkout.md
```

```text
checkout.md: 1 diagram, 3 parts, checked for a 1088 px column

  line 3   3 parts   752 x 83   phone 168 x 287 of 328
```

The diagram starts on line 3. It's drawn 752 by 83 pixels on a wide page and 168 by 287 on a phone, where 328 pixels across fit. If you misspell an ID, this is where you hear about it, with the line to fix.

## Look at it

```sh
npx -y @steamfield/relay sheet checkout.md --out drawings
```

```text
checkout.md: 1 diagram, 3 parts, checked for a 1088 px column

  line 3   3 parts   752 x 83   phone 168 x 287 of 328

drawings/index.html
```

Open `drawings/index.html` in a browser to see the drawing. The steps don't play on that page. They do in Playground, and this prints an address that opens your diagram there:

```sh
npx -y @steamfield/relay link checkout.md
```

```text
https://relay.steamfield.io/playground/#playground/v1/VY7BCsIwEETv-YohUNBDD_6AKJ4EQRFvpZC0WUmwbUKyVfx7aVpBj_PYebNKqZ5ir50R986_Wqsj43QVgA6hOlhqH37kGmW5hQ6uOkdDMWF_Oc7MNNUqMyT2kda1EEBR7CJ1-o3NHBJTQBqb3jHk17mABLYEPynkck2DmdYxT_4q9JMgb5am_ZwSHP_XHPJXQiklPg
```

Send it to a colleague and they can press play without installing anything. The diagram is in the address itself, so nothing was uploaded.

## Where to go next

| You want to | Read |
| --- | --- |
| Write a sequence, a Gantt chart or a longer story | [Write a Relay diagram](author-guide.md) |
| Split up a system with more than ten parts | [Draw a large system](large-systems.md) |
| Put the drawings on your site | [Publish on your site](publish.md) |
| Get an SVG from a script | [Draw an SVG in Node](render.md) |
| Show Markdown that arrives in the browser | [Show Markdown in an app](reader.md) |
| Use your team's colors | [Use your own colors](colors.md) |
| Change the outlines, corners and font | [Pick a theme](themes.md) |
| Fail a CI job on a broken diagram | [The relay command](command.md) |
| Have Claude Code or Codex draw for you | [Use Relay with a coding agent](agents.md) |
| See the drawing while you edit | [Preview in VS Code and Cursor](vscode.md) |
