# Relay · Phase 2 QA

[Open Shop](http://127.0.0.1:4319/#shop) · [Watch the walkthrough](../../evidence/009/walkthrough.mp4) · [Compare the output](../../evidence/009/Comparison.md) · [Review evidence](../../evidence/009/README.md)

This local preview generates diagrams from the Markdown you can edit below each example. Try **Phone** before and during a story. Use **Markdown** to reach the editor and **Render** or Cmd/Ctrl + Enter to apply a change. Each example keeps a separate draft until you reload. Source goes to the local Node process. There is no save service.

## Phase 2.1 motion checks

Refresh the preview before testing. [Watch the new recording](../../evidence/009/motion.mp4) or try these paths.

1. [Platform](http://localhost:4319/#platform) → **Orders** → **Payment client** → **Back** twice. Watch the neighbors and routes move through the frame. Try the parent breadcrumb and the outline. A distant jump fades briefly. Repeat at phone width after panning the root.
2. [Shop](http://localhost:4319/#shop) → **Paid**. Watch Retry, Approved and Paid from 6.4 to 8.5 seconds. It should stay paused there. Press Paid again and interrupt it with **Charge**. Charge should stop at 0.7 seconds. Continue resumes the full story.
3. Select **Paid** and inspect the Retry delivery at 7.1 seconds. Drag the slider or enter Payments during a transfer. Return to the same paused frame. With reduced motion on, the same controls should switch immediately.
4. [rr](http://localhost:4319/#rr) → **Release** changes ownership without a transfer. Check the status cue, then try **Next** for a refusal followed by a successful claim.

## Five-minute demo

1. [Shop](http://127.0.0.1:4319/#shop) opens at a timeout. Click **Payments**, then **Retries**. Play the inner story. From **Views**, choose **Orders**. **Back** should return to Retries. Click **Shop** in the path to skip levels. The original timeout is still paused at 3.9 seconds. Select **Paid** and inspect the **Retry** delivery to see the attempt before the final answer.
2. [Platform](http://127.0.0.1:4319/#platform) is a static map with 23 parts. Follow the emphasized request into **Orders** and then **Payment client**. Switch to Phone. Both interiors should read without sideways scrolling. The overview has a scrollable frame. Try reaching the same destination from **Views** without panning.
3. [rr](http://127.0.0.1:4319/#rr) opens at **Busy**. Find the finished m1-linux task. It still belongs to Agent 1. Select **Release**, **Claim** and **Next** to see who can use the host and why another attempt fails.
4. [Foreman](http://127.0.0.1:4319/#foreman) opens with a held question. Select **Resume** and inspect its individual deliveries. Does the drawing make it clear that the worker is still waiting when Claude answers, until the reply reaches it?
5. [Billing](http://127.0.0.1:4319/#billing) opens at **Error**. The file was stored but the receipt was refused. Inspect the deliveries, then **Retry**. On phones the delivery list scrolls independently so the latest refusal stays visible.
6. Compare [plain billing](http://127.0.0.1:4319/#plain-billing) with the story. Open [Ticket kiosk](http://127.0.0.1:4319/#transfer), change a name or add a branch, render again and check the route on your phone.

For a harder check, open [Two shops](http://127.0.0.1:4319/#duo). Start one player and open its Payments view during the first transfer. The other poster should stay put. Return and continue from the frozen position. [Shop + Platform](http://127.0.0.1:4319/#combined) uses the same identifiers in two different systems. Both Orders destinations should make sense in their own context.

## Paste your own example

Replace the editor contents with the following fenced block. Try removing the closing bracket from the last label, render, then repair the reported line. Remove the lines beginning with `%%@` to compare the ordinary flowchart.

````markdown
```mermaid
flowchart LR
  desk[Ticket office] --> seats[Seat holds]
  seats --> gate[Entry scanner]
  %%@relay 1
  %%@step reserve "The office reserves a seat"
  %%@send desk -> seats "Reserve"
  %%@owner seats desk
  %%@step admit "The scanner accepts the ticket and releases the hold"
  %%@send seats -> gate "Admit"
  %%@owner seats -
  %%@state gate done
```
````

The preview accepts Mermaid flowchart fences within a Markdown document up to 96 KiB. See the [supported language](../../Language.md) and the source for [Shop](../../Examples/shop.md). A broken interior can leave its parent and siblings usable. This is an integration proof with a restricted grammar. It does not install a Markdown reader, extension or library.

## Run locally

From the repository root with Node 24, run the following if the QA server is stopped.

```sh
cd proof/009
npm ci
npm start
```

Open [the local app](http://127.0.0.1:4319/). Set `PORT` to run another copy. From the same directory, run `npm exec -- playwright-core install chromium` once if needed, then `npm run verify` to regenerate the scorecard and browser captures. The [separate study server](../../experiments/008/study/README.md) uses fixed layouts to compare stills, manual inspection and playback without the editor.

## What to judge

Can you tell who holds a resource, who is waiting and what happened last without playing? Can you find a nested view and return without losing your place? Compare the [original pages](../../evidence/009/references/README.md) and [chosen design](../../mocks/README.md) at the same width. Flag any place where the automatic result needs hand positioning to meet that quality bar. Record the decision in the [tracker](../../README.md#integrated-feasibility-preview).
