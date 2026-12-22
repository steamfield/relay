/** What Relay says when it can't compile a file. */

/** Why, and how to put it right, in Relay's own words. */
export type Problem = { line?: number; message: string; repair: string };

type Diagnostic = Omit<Problem, "line"> & { range?: { line: number } };

/** Keeps what a person needs of one of Relay's diagnostics. */
export function problemOf({ message, repair, range }: Diagnostic): Problem {
  return { line: range?.line, message, repair };
}

/**
 * The error that stops the build when an example on the page doesn't compile.
 *
 * @param what Names the example, as the start of a sentence.
 */
export function compileError(what: string, problem: Problem | undefined): Error {
  if (!problem) return new Error(`${what} failed to compile, and Relay gave no reason.`);
  const { line, message, repair } = problem;
  const where = line === undefined ? "" : `Line ${line}: `;
  return new Error(`${what} failed to compile. ${where}${message} ${repair}`);
}
