/** The file the agent works on, `docs/checkout.md`, after each of its edits. */

/** What the agent finds: the parts and their links, in plain Mermaid. */
const FLOWCHART = `flowchart LR
  shop[Shop] --> orders[Orders]
  orders --> payments[Payments]
  payments --> bank[Bank]
  orders --> db[(Orders DB)]
  orders -.-> mail[Receipts]`;

/** The agent's mistake: the bank's ID is `bank`. */
const MISTAKE = '  %%@send payments -> banks "Charge" blocked';
const CORRECTION = '  %%@send payments -> bank "Charge" blocked';

const VAGUE = '  %%@state orders waiting "Open"';
const CLEAR = '  %%@state orders waiting "For the payment"';

const STORY = `  %%@relay 1
  %%@view checkout "Checkout"
  %%@kind shop client
  %%@kind bank external
  %%@kind mail worker
  %%@poster timeout
  %%@step order "A customer places an order"
  %%@send shop -> orders "Order"
  %%@then
  %%@send orders -> payments "Charge"
  %%@step timeout "The bank doesn't answer, so the order waits"
${MISTAKE}
  %%@state payments waiting "Retry in 1 min"
${VAGUE}
  %%@step retry "A minute later the retry goes through"
  %%@send payments -> bank "Retry"
  %%@then
  %%@send bank -> payments "Paid"
  %%@state payments done "Paid"
  %%@then
  %%@send payments -> orders "Paid"
  %%@state orders done "Paid"`;

const fileWith = (diagram: string) => `# Checkout\n\n\`\`\`mermaid\n${diagram}\n\`\`\`\n`;

/** One line of the file and what the agent puts in its place. */
export type LineChange = { from: string; to: string };

/** Indentation says nothing once a line stands alone. */
const change = (from: string, to: string): LineChange => ({ from: from.trim(), to: to.trim() });

export const correction = change(MISTAKE, CORRECTION);
export const clarification = change(VAGUE, CLEAR);

/** The lines the agent adds first, as they are in the file. */
export const addedLines = STORY.split("\n").map((line) => line.trim());

/** The file before the agent, after its first edit, and after each change to a line. */
export const plain = fileWith(FLOWCHART);
export const withMistake = fileWith(`${FLOWCHART}\n\n${STORY}`);
export const corrected = withMistake.replace(correction.from, correction.to);
export const clarified = corrected.replace(clarification.from, clarification.to);
