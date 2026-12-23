/** The same examples are readable with and without the switches. */
import type { Locator, Page } from "@playwright/test";
import { viewTitle } from "./diagram";
import { expect } from "./test";

export const shop = (page: Page) =>
  page.getByRole("region", { name: "It works for large systems too" });
export const start = (page: Page) =>
  page.getByRole("region", { name: "Try it with your own diagram" });
export const compare = (page: Page) =>
  page.getByRole("region", { name: "The same file, drawn by Mermaid and by Relay" });
export const choice = (section: Locator, name: "Flowchart" | "Sequence" | "Mermaid" | "Relay") =>
  section.getByRole("radio", { name, exact: true });
export const stripe = (page: Page) => shop(page).getByRole("button", { name: "Explore Stripe" });
export const charge = "Stripe asks the bank to charge the card";
export const answer = "The bank approves, and checkout can finish";

export async function openStripe(page: Page) {
  await expect(stripe(page)).toBeVisible();
  await stripe(page).click();
  await expect(viewTitle(shop(page))).toHaveText("Stripe");
}

export async function expectStripe(page: Page) {
  const drawing = shop(page).getByRole("region", { name: "Stripe", exact: true });
  await expect(drawing).toBeVisible();
  for (const label of ["Orders", "Stripe", "Bank", "Charge $42", "Paid"])
    await expect(drawing).toContainText(label, { useInnerText: true });
}

export async function expectPlainFlowchart(section: Locator) {
  const code = section.getByRole("code").filter({ hasText: "flowchart" });
  await expect(code).toBeVisible();
  await expect(code).toContainText("customer -->|Emails| front-desk");
  await expect(code).not.toContainText("%%@");
  const drawing = section.getByRole("region", { name: "System diagram" });
  await expect(drawing).toBeVisible();
  await expect(drawing).toContainText("Emails", { useInnerText: true });
}

export async function expectPlainSequence(section: Locator) {
  const code = section.getByRole("code").filter({ hasText: "sequenceDiagram" });
  await expect(code).toBeVisible();
  await expect(code).toContainText(/->>.*: Charge \$42/);
  await expect(code).not.toContainText("%%@");
  const drawing = section.getByRole("region").filter({ hasText: "Charge $42" });
  await expect(drawing).toBeVisible();
  await expect(drawing).toContainText("Charge $42", { useInnerText: true });
}

export const sequenceSource = (section: Locator) =>
  section.getByRole("figure").filter({ hasText: "sequenceDiagram" });

export async function expectComparison(section: Locator, name: "Mermaid" | "Relay") {
  const source = sequenceSource(section);
  await expect(source).toBeVisible();
  await expect(source).toContainText(/->>.*: Charge \$42.*-->>.*: Paid/s, { useInnerText: true });
  const drawing = section.getByRole("img", { name: new RegExp(`^${name}\\b`) });
  await expect(drawing).toBeVisible();
  for (const message of ["Charge $42", "Paid"])
    await expect(drawing).toContainText(message, { useInnerText: true });
}

export async function expectLegend(page: Page) {
  const docs = page.getByRole("tabpanel", { name: "Docs site" });
  const drawing = docs
    .getByRole("region", { name: "System diagram" })
    .filter({ hasText: "Receipts" });
  await expect(drawing).toBeVisible();
  await expect(drawing).toContainText("Handles card details", { useInnerText: true });
}
