/** Shows a diagram's source above the drawing Relay makes of it. */
import type { Root } from "mdast";

/**
 * A remark plugin that puts one listing above each run of connected `mermaid` fences, holding the
 * source of them all. It runs before `remarkRelay`, which replaces the fences. The listing has no
 * `position`, because that's how `remarkRelay` finds a fence.
 */
export function sourceListing(): (tree: Root) => void {
  return () => {
    throw new Error("Not implemented");
  };
}
