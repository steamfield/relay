/** Step times of a published diagram, by view path. The build writes them and the demos read them. */
export type StepTime = {
  id: string;
  start: number;
  /** When its last message has arrived. The rest, up to `end`, is time to read. */
  settleAt: number;
  end: number;
};
export type StepTimes = Record<string, StepTime[]>;

/** Reads the step times out of a compiled view. One without a story has none. */
export function timesOf({ story }: { story: { steps: readonly StepTime[] } | null }): StepTime[] {
  const steps = story?.steps ?? [];
  return steps.map(({ id, start, settleAt, end }) => ({ id, start, settleAt, end }));
}

/**
 * Finds one step's times.
 * @throws {Error} When the example no longer has that step.
 */
export function stepTime(times: StepTimes, path: string, step: string): StepTime {
  const found = times[path]?.find(({ id }) => id === step);
  if (!found) throw new Error(`The view "${path}" has no step "${step}".`);
  return found;
}
