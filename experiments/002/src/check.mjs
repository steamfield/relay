// Gate for the measurement strategy. Exit 1 when any assertion fails.
//   node src/check.mjs                      restored run (expected: all PASS)
//   DEFECT=wrong-weight node src/check.mjs  negative control: estimator uses the 400 table for every weight
//   DEFECT=kern-on node src/check.mjs       negative control: estimator kerns while Relay text renders with font-kerning:none
import { analyze } from './analyze.mjs';

const BUDGET_PX = 0.5; // pre-registered: worst overshoot on covered strings, candidate font present
const r = analyze();
const tests = [
  ['T1 candidate estimate never undershoots a browser by more than budget', r.margin.maxOver <= BUDGET_PX, `worst overshoot ${r.margin.maxOver} px (budget ${BUDGET_PX}) at ${r.margin.popWorst.id} in ${r.margin.popWorst.run}`],
  ['T2 unmapped code points get an upper bound in every engine', r.approxUnsafe.length === 0, r.approxUnsafe.length ? `unsafe: ${r.approxUnsafe.join(', ')}` : 'all flagged strings estimated at or above browser width'],
  ['T3 fallback envelope covers every system face tested', r.envUnder <= 0.02, `worst envelope overshoot ${r.envUnder} px`],
];
console.log(`defect: ${r.defect || 'none'}`);
for (const [name, ok, detail] of tests) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${detail}`);
process.exit(tests.every((t) => t[1]) ? 0 : 1);
