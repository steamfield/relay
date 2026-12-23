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
  return new Error(`${what} failed to compile. ${inWords(problem)}`);
}

/** The error that stops the build when an example compiles but doesn't fit where the page shows it. */
export function misfitError(what: string, problem: Problem): Error {
  return new Error(`${what} doesn't fit its column. ${inWords(problem)}`);
}

/** The error that stops the build when the colors an example uses are hard to read or incomplete. */
export function paletteError(what: string, problem: Problem): Error {
  return new Error(`${what} has a problem with its colors. ${inWords(problem)}`);
}

function inWords({ line, message, repair }: Problem): string {
  return `${line === undefined ? "" : `Line ${line}: `}${message} ${repair}`;
}
