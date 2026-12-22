/** The tour's four moments, in order: what the reader sees beside the diagram, and where it is. */
export type Moment = { title: string; detail: string; path: string; step: string };

export const moments: readonly Moment[] = [
  {
    title: "The bank doesn’t answer",
    detail: "Payments and Orders both wait.",
    path: "checkout",
    step: "timeout",
  },
  {
    title: "Payments opens",
    detail: "The charge is waiting in the retry queue.",
    path: "checkout.payments",
    step: "queued",
  },
  {
    title: "Back to the checkout",
    detail: "It carries on from where it stopped, and the retry goes through.",
    path: "checkout",
    step: "retry",
  },
  {
    title: "The order closes",
    detail: "The payment is done and the receipt goes out.",
    path: "checkout",
    step: "paid",
  },
];
