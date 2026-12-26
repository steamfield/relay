/** Restores the original line endings that a browser text area normalizes. */
const newline = /\r\n|\r|\n/g;

function mostCommon(endings: string[]) {
  const counts = new Map([
    ["\n", 0],
    ["\r\n", 0],
    ["\r", 0],
  ]);
  for (const ending of endings) counts.set(ending, (counts.get(ending) ?? 0) + 1);
  let best = "\n";
  for (const [ending, count] of counts) if (count > (counts.get(best) ?? 0)) best = ending;
  return best;
}

/** Preserves the BOM and endings of matching lines on either side of the edit. */
export function encode(before: string, markdown: string) {
  const bom = before.startsWith("\uFEFF") ? "\uFEFF" : "";
  const old = before.slice(bom.length).split(newline);
  const lines = markdown.replace(/^\uFEFF/, "").split(newline);
  const endings = before.match(newline) ?? [];
  const preferred = mostCommon(endings);
  let start = 0;
  while (start < old.length && old[start] === lines[start]) start++;
  let end = lines.length;
  const offset = old.length - lines.length;
  while (end > start && end + offset > start && lines[end - 1] === old[end - 1 + offset]) end--;
  for (let i = 0; i < lines.length - 1; i++) {
    let ending = preferred;
    if (i < start) ending = endings[i] ?? preferred;
    if (i >= end) ending = endings[i + offset] ?? preferred;
    lines[i] += ending;
  }
  return bom + lines.join("");
}
