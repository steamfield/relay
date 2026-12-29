/**
 * The agent's session: what it is asked, does and answers, and the file each of its edits leaves.
 * `tests/agent-session.test.mjs` in the repository's root runs the checks for real and compares them.
 */
import type { DemoScript, Line, Step } from "@steamfield/ui/script";
import {
  addedLines,
  clarification,
  clarified,
  corrected,
  correction,
  type LineChange,
  plain,
  withMistake,
} from "./checkout-file.ts";

export type SessionFile = {
  markdown: string;
  /** False while Relay refuses the file. The page keeps the drawing before it. */
  draws: boolean;
};

/** One thing that happens, with the file it leaves when it changes the file. */
type Beat = { step: Step; leaves?: SessionFile };

const FILE = "docs/checkout.md";

/** How the relay command answers for the file with the mistake in it. */
const REFUSED: Line[] = [
  "docs/checkout.md: Review the marked errors before publishing.",
  "",
  { text: "docs/checkout.md:22 error E_REFERENCE Unknown node banks.", tone: "fail" },
  "  Use one of: shop, orders, payments, bank, db, mail.",
];

/** How it answers once the file draws. */
const ACCEPTED: Line[] = [
  "docs/checkout.md: 1 diagram, 6 parts, checked for a 1088 px column",
  "",
  "  checkout   6 parts   1086 x 332   phone 288 x 529 of 328",
];

const ask = (text: string): Beat => ({ step: { kind: "user", text } });
const say = (text: string): Beat => ({ step: { kind: "agent-text", text } });

const write = (lines: readonly string[], leaves: SessionFile): Beat => ({
  step: { kind: "tool-call", name: "write", args: FILE, output: lines },
  leaves,
});

const edit = ({ from, to }: LineChange, leaves: SessionFile): Beat => ({
  step: {
    kind: "tool-call",
    name: "edit",
    args: FILE,
    output: [{ text: `- ${from}`, tone: "muted" }, `+ ${to}`],
  },
  leaves,
});

const check = (output: readonly Line[], status: "done" | "error"): Beat => ({
  step: { kind: "tool-call", name: "run", args: `npx relay check ${FILE}`, status, output },
});

const beats: readonly Beat[] = [
  ask("Show what happens when the bank times out"),
  write(addedLines, { markdown: withMistake, draws: false }),
  check(REFUSED, "error"),
  say("There is no part called banks. The bank’s ID is bank."),
  edit(correction, { markdown: corrected, draws: true }),
  check(ACCEPTED, "done"),
  say("The drawing now shows the order waiting while Payments tries the bank again."),
  ask("Make the waiting part clearer"),
  edit(clarification, { markdown: clarified, draws: true }),
  check(ACCEPTED, "done"),
  say("Orders now says what it is waiting for: the payment."),
];

export type Session = {
  script: DemoScript;
  /** The file before the agent changes it. */
  before: string;
  /** The file after each step that changes it, by the step's place in the script. */
  files: ReadonlyMap<number, SessionFile>;
};

export const session: Session = {
  script: { id: "relay-agent", steps: beats.map(({ step }) => step) },
  before: plain,
  files: new Map(beats.flatMap(({ leaves }, index) => (leaves ? [[index, leaves] as const] : []))),
};
