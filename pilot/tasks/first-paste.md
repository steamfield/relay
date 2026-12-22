# R5 · First paste

**Who:** the same five authors, straight after R1. **Limit:** 30 seconds. **Record:** task `R5`, story `checkout`.

This is the first time the author sees the product. The [cross-host journey](r5.md) is the other half of R5 and comes later.

## Prepare

Do this with the screen turned away, because the Playground opens on a finished example that would give away R2.

1. Open `http://127.0.0.1:8080/#playground` in a fresh browser profile, 1120 px wide.
2. Click in the source editor, select everything and delete it. The page then says it expected Markdown. Don't reload, since that brings the example back.
3. Copy the graph from the participant sheet to the clipboard, without the ` ``` ` lines.

## Run

1. Turn the screen back and say: "Your clipboard has a small diagram written as text. Paste it here and tell me when you can see the diagram. Please leave the Examples menu alone."
2. Start the stopwatch when they paste.
3. Stop it when a correct diagram is showing. Check it against the [answer](../moderator/answers.md#r5-first-paste). The clock measures the product, so don't wait for them to speak.
4. At 30 seconds without a correct diagram, record `timeout`. Then help, so they can start R2.

Leave the page open and go straight to [R2](r2.md). If they opened an example, mark their R2 row `exposed`. This result still counts, and [the README](../README.md#exclude-and-replace) says how to replace them.

## Threshold

At least four of five authors have a correct diagram within 30 seconds of pasting.

## Participant sheet

Paste this into the editor.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]
```
