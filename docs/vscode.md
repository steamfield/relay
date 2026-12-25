# Preview in VS Code

See the diagrams beside the Markdown you're editing, with errors marked at the line to fix.

The extension isn't in the Marketplace, so you build it yourself. It takes a minute or two.

## Build and install it

You need Node 24, `git`, `zip`, and VS Code desktop 1.150.0 or newer.

```sh
git clone https://github.com/steamfield/relay.git
cd relay
npm ci
npm run build
node apps/vscode/build.mjs
code --install-extension .qa/relay-diagrams-0.1.0.vsix
```

The build prints the path of the file it wrote, and the last command ends with "Extension 'relay-diagrams-0.1.0.vsix' was successfully installed." If your shell doesn't know `code`, run **Extensions: Install from VSIX...** in VS Code and choose that file.

To update, pull and run the last four commands again. To remove the extension:

```sh
code --uninstall-extension relay-local.relay-diagrams
```

VS Code for the Web and virtual workspaces aren't supported.

## Preview a file

Open a Markdown file and run **Relay: Open Side Preview**. The preview follows your edits before you save, and problems show up in the editor. It draws fences with or without a `%%@relay 1` line, and shows a type Relay doesn't draw, such as `journey`, as source.

VS Code's own **Markdown: Open Preview to the Side** stays as it was. It doesn't play Relay's steps.

If you don't have a diagram yet, **Relay: Insert Relay Diagram** adds this one at the cursor:

```mermaid
flowchart LR
  app[App] --> worker[Worker]
  %%@relay 1
  %%@step start "The worker receives a job"
  %%@send app -> worker "Start"
  %%@state worker running
```

Change `Worker` to `Printer`, and the drawing changes with it. Rename `worker` in the last line only, and you get an error there that names the parts you can use.

## See every diagram at once

**Relay: Show All Views** draws every diagram in the file on one page, with its size and anything to fix. If your site's column is narrower than 1088 pixels, set `relay.columnWidth` to its width, and Relay draws and warns for that.

## Rename a part

Put the cursor on the ID of a part or a task and press F2. **Rename Symbol** changes it everywhere it appears, connected diagrams included.

## Save an SVG

**Relay: Export Diagram as SVG** saves the diagram under the cursor.

## Use your colors

Set `relay.colors` in your settings to draw in [your team's colors](colors.md). If one of them can't be used, the preview says what to fix and draws in Relay's colors.
