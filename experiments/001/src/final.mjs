// The final rule sets chosen by the ladder in run.mjs (kept here so tests and the
// sensitivity check share them).
export const LADDER_FINAL = {
  elk: { crossings: true, layerBound: 4, placement: true, spacing: true, ports: true, headingSlot: true },
  dagre: { spacing: true, orthogonal: true, headingSlot: true, splitRanks: 6 },
};
