# RFC 012 · Timeline and text outcomes

15 December 2026 · Astra · Node 24.21.0

[Compiled timings and transcripts](stories.json) cover checkout, Foreman, rr, billing and Shop. Each step stores the facts at entry. [Sampling](../../src/story/sample.ts) applies up to four phases, including writes at the exact arrival. A named outcome uses the final arrival of that step. The poster can be a later outcome while the unstarted playhead remains at zero.

| Example and time in ms | Expected observation |
| --- | --- |
| Checkout 3,899 → 3,900 | API changes from running to waiting for the write. Jobs is running. |
| Checkout 6,400 → 7,100 | Saved travels back from Jobs from offset 1 on the original route. Jobs finishes at arrival. |
| Checkout with inserted retry | Second attempt appears in the retry outcome. Saved starts at 10,400. |
| rr 3,200 → 7,700 | Linux finishes while held by Agent 1. Release leaves it idle with no owner. |
| rr 14,800 → 15,500 | Mini remains held by Agent 2 after refusing Agent 3. The next probe reaches Linux and Agent 3 acquires it. |
| Foreman 11,600 → 12,300 | The board receives the answer. Commands waits until the second delivery before running. |

[Fourteen tests](../../tests/story.test.mjs) compare complete sampled frames against a replay from zero that ignores checkpoints. The order mixes forward and backward seeks one millisecond before, at and after boundaries, including the final hold. Dense and sparse fixtures each use 24 nodes and 40 steps of four phases. Invalid times and unknown steps return diagnostics and leave the prior frame unchanged.

The isolated late-arrival mutation failed the checkout assertion at 3,900 ms. Dropping reverse direction failed at 6,400 ms. Leaking the lock through release failed rr at 7,700 ms. Restoring each rule returned the suite to green. The [review checks](../../tests/review.test.mjs) also tie the final outcome to the written account.

After the [foundation build](../010/README.md), run `node --test tests/story.test.mjs`. With the gallery running, `node evidence/016/gallery.mjs` regenerates the tables. The digest from `shasum -a 256 src/story/* tests/story.test.mjs | shasum -a 256` was `eb71690df84348d456ba22256d056f929c9e3a0e450f62aba66da2487f08e19e`. These results cover discrete time. Playback, paint and interruption remain with 017.
