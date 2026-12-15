import { applyWrites } from './sample.mjs';

// Hand-encoded checkout (Language.md) and rr (Scenarios.md A). Route lengths are synthetic.
const send = (from, to, label = null, tone = null) => ({ from, to, label, tone });
const state = (id, value, detail = null) => [id, 'state', value, detail];
const owner = (id, value) => [id, 'owner', value];
const phase = (sends, ...writes) => ({ sends, writes });
const step = (id, caption, duration, ...phases) => ({ id, caption, duration, phases });

export const stories = {
  checkout: {
    nodes: ['app', 'api', 'jobs'], routes: { 'app>api': 90, 'api>jobs': 140 }, poster: 'waiting',
    steps: [
      step('submit', 'Checkout submits the order', 3200,
        phase([send('app', 'api')], state('api', 'running'))),
      step('waiting', 'The API waits for the store', 3200,
        phase([send('api', 'jobs')], state('api', 'waiting', 'Awaiting write'), state('jobs', 'running'))),
      step('saved', 'The store confirms the write', 3200,
        phase([send('jobs', 'api', 'Saved')], state('jobs', 'done'), state('api', 'done'))),
    ],
  },
  rr: {
    nodes: ['one', 'two', 'three', 'four', 'mini', 'linux', 'spare'],
    routes: { 'one>mini': 100, 'one>linux': 140, 'one>spare': 180, 'two>mini': 120,
      'three>mini': 160, 'three>linux': 200, 'four>spare': 105 },
    poster: 'busy',
    steps: [
      step('split', 'Agent 1 takes all three hosts', 3200,
        phase([send('one', 'mini', 'Lock'), send('one', 'linux', 'Lock'), send('one', 'spare', 'Lock')],
          state('one', 'running', 'Three tasks'), owner('mini', 'one'), state('mini', 'running', 'test-api'),
          owner('linux', 'one'), state('linux', 'running', 'test-web'), owner('spare', 'one'), state('spare', 'running', 'test-jobs'))),
      step('busy', 'Agents 2 and 3 wait on the laptop while Agent 1 holds every lock', 4500,
        phase([], state('linux', 'done', 'test-web passed'), state('two', 'waiting', 'Retry pending'), state('three', 'waiting', 'Retry pending'))),
      step('release', 'The last task finishes and all three hosts release their locks', 1500,
        phase([], state('one', 'running', 'Collecting results'), owner('mini', null), state('mini', 'idle'),
          owner('linux', null), state('linux', 'idle'), owner('spare', null), state('spare', 'idle'))),
      step('results', 'The three results return to Agent 1', 1700,
        phase([send('mini', 'one', 'Passed'), send('linux', 'one', 'Passed'), send('spare', 'one', 'Passed')],
          state('one', 'done', '3 passed'))),
      step('claim', 'Agent 2 retries first and gets m4-mini', 3200,
        phase([send('two', 'mini')], state('two', 'running'), owner('mini', 'two'), state('mini', 'running'))),
      step('next', 'Agent 3 finds m4-mini taken and gets m1-linux', 3200,
        phase([send('three', 'mini', 'Locked', 'blocked')]),
        phase([send('three', 'linux', 'Lock')], state('three', 'running'), owner('linux', 'three'), state('linux', 'running'))),
      step('arrive', 'Agent 4 takes the remaining free host without waiting', 3200,
        phase([send('four', 'spare')], state('four', 'running'), owner('spare', 'four'), state('spare', 'running'))),
    ],
  },
};

export function encode(story, format) {
  const snapshot = format === 'snapshots';
  const facts = Object.fromEntries(story.nodes.map(id => [id, { state: 'idle', detail: null, owner: null }]));
  let start = 0;
  const steps = story.steps.map(({ id, caption, duration, phases }) => {
    const checkpoint = { ...facts };
    let settle = start;
    const timed = phases.map(({ sends, writes }) => {
      const depart = settle;
      settle += sends.length ? 700 : 0;
      const transfers = sends.map(send => {
        const forward = send.from + '>' + send.to;
        const reverse = !Object.hasOwn(story.routes, forward);
        const route = reverse ? send.to + '>' + send.from : forward;
        return { ...send, route, reverse, length: story.routes[route] };
      });
      applyWrites(facts, writes);
      return { depart, arrive: settle, transfers, ...(snapshot ? { after: { ...facts } } : { writes }) };
    });
    const end = start + duration;
    const result = { id, caption, start, end, settle, checkpoint, timed };
    start = end;
    return result;
  });
  return { format, total: start, poster: steps.find(step => step.id === story.poster).settle, steps };
}
