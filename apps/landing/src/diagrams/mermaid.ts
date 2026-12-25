/**
 * Mermaid's own drawings of the examples, unaltered. `npm run mermaid` saves them.
 */
import checkoutDark from "./checkout.mermaid.dark.svg?raw";
import checkout from "./checkout.mermaid.svg?raw";
import colorsDark from "./checkout-colors.mermaid.dark.svg?raw";
import colors from "./checkout-colors.mermaid.svg?raw";
import retriesDark from "./checkout-payments.mermaid.dark.svg?raw";
import retries from "./checkout-payments.mermaid.svg?raw";
import paymentDark from "./payment.mermaid.dark.svg?raw";
import payment from "./payment.mermaid.svg?raw";

/**
 * Each example's drawings, and the id Mermaid gave them. Every other id and every style rule in a file
 * starts with it.
 */
const drawings = {
  checkout: { id: "mermaid-checkout", light: checkout, dark: checkoutDark },
  "checkout-colors": { id: "mermaid-checkout", light: colors, dark: colorsDark },
  "checkout-payments": { id: "mermaid-checkout-payments", light: retries, dark: retriesDark },
  payment: { id: "mermaid-payment", light: payment, dark: paymentDark },
};

/**
 * Returns a drawing with its ids renamed, so a page can hold it more than once. Mermaid 13 also calls
 * it an image without a name. The page names it on the element around it, so those attributes go.
 *
 * @param id Unique on the page.
 */
export function mermaidDrawing(
  example: keyof typeof drawings,
  id: string,
  theme: "light" | "dark" = "light",
): string {
  return drawings[example][theme]
    .replaceAll(drawings[example].id, id)
    .replace(/^(<svg[^>]*) role="img" aria-roledescription="\w+"/, '$1 role="presentation"');
}
