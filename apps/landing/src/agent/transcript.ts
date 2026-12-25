/** How the transcript reads: its pace, and the words on its messages and tool calls. */
import type { AgentDemoLabels, ToolRegistry } from "@steamfield/ui/react/agent-demo";
import type { Timing } from "@steamfield/ui/sequencer";

export const timing: Partial<Timing> = {
  thinkingAfterUser: [500, 700],
  toolMs: () => 800,
  gapMs: [900, 1200],
};

export const labels: Partial<AgentDemoLabels> = {
  transcript: "Agent’s session",
  idleStatus: "An example of an agent’s session.",
  completeStatus: "The session has finished.",
};

export const tools: ToolRegistry = {
  write: { label: "Added to", runningLabel: "Adding to" },
  edit: { label: "Changed", runningLabel: "Changing" },
  run: { label: "Ran", runningLabel: "Running" },
};
