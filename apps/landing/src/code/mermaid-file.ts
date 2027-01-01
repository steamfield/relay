/** Turns the lines of one diagram into the Markdown file that Relay reads. */
const FENCE = "```";

/** Puts a diagram's own lines in a fence, and says how many lines the file has before them. */
export const mermaidFile = (source: string) => ({
  markdown: `${FENCE}mermaid\n${source}\n${FENCE}`,
  linesBefore: 1,
});
