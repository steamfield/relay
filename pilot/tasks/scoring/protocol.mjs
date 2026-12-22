/** The pilot's rules as data: what a results row may say, and the limits and thresholds each task is held to. */

/** Column names of `results.csv`, in file order. */
export const columns = [
  'candidate',
  'cohort',
  'participant',
  'task',
  'story',
  'width',
  'method',
  'variant',
  'outcome',
  'seconds',
  'rank_relay',
  'rank_mermaid',
  'rank_beautiful',
  'complaint',
  'excluded',
  'familiarity',
  'device',
  'first_action',
  'answer',
  'reason',
]

/** Participant ID prefix for each cohort. IDs carry no personal details. */
export const cohorts = {
  authors: 'author',
  readers: 'reader',
  navigators: 'navigator',
  reviewers: 'reviewer',
  rehearsal: 'agent',
}

/**
 * Reasons that take a trial out of the count. A failed trial is never excluded for failing.
 * `prerequisite` marks an earlier task that a replacement had to do before the one they were brought in for.
 */
export const exclusions = ['exposed', 'familiar', 'unmatched', 'prerequisite']

/** How well a reader knew a recovery tool before the session. */
export const familiarities = ['none', 'some', 'regular']

/** `waited` is a correct answer given only after the story came round again. */
export const outcomes = ['pass', 'fail', 'timeout', 'waited']

/** People in each cohort of the release pilot. */
export const PANEL_SIZE = 5

/** Successes needed wherever the protocol says "four of five". */
export const PANEL_REQUIRED = 4

/** How many authors must prefer Relay over each other renderer, per graph and width. */
export const preferenceRequired = { mermaid: 4, beautiful: 3 }

/** Relay's largest allowed share of the other tool's median recovery time, in percent. */
export const recoveryTimePercent = { mermaid: 75, cinegram: 110 }

/**
 * Each task's cohort, stories and rules. `people` is how many counted trials each story needs,
 * `limit` is in seconds, `precedes` marks a task that a replacement may have to repeat first, and `label` says in the report what a passing trial shows.
 */
export const tasks = {
  R1: {
    cohort: 'authors',
    stories: ['checkout', 'rr', 'billing'],
    widths: [360, 1120],
    people: PANEL_SIZE,
    ranked: true,
  },
  R5: { cohort: 'authors', stories: ['checkout'], people: PANEL_SIZE, limit: 30, precedes: true, label: 'diagram within 30 s of the first paste' },
  R2: { cohort: 'authors', stories: ['checkout'], people: PANEL_SIZE, limit: 600, label: 'all four edits within 10 min' },
  'R2-fanout': { cohort: 'authors', stories: ['upload'], people: 1, label: 'unfamiliar fan-out written' },
  R4: { cohort: 'authors', stories: ['markdown', 'html'], people: 1, label: 'clean install works' },
  'R5-hosts': {
    cohort: 'authors',
    stories: ['mixed', 'held', 'resume', 'shop'],
    people: 1,
    label: 'hosts agree',
  },
  R3: { cohort: 'readers', stories: ['rr', 'foreman'], people: PANEL_SIZE, limit: 45, precedes: true, label: 'both answers correct within 45 s' },
  recovery: {
    cohort: 'readers',
    stories: ['rr', 'foreman'],
    methods: ['relay', 'mermaid', 'cinegram'],
    variants: { rr: ['rr-1', 'rr-2', 'rr-3'], foreman: ['foreman-1', 'foreman-2', 'foreman-3'] },
    people: PANEL_SIZE,
    limit: 45,
  },
  R6: { cohort: 'navigators', stories: ['shop'], people: PANEL_SIZE, limit: 90, label: 'whole journey within 90 s' },
  'R6-check': {
    cohort: 'reviewers',
    stories: ['keyboard', 'reduced-motion', 'sibling-jump', 'exact-return', 'no-hidden-work'],
    people: 1,
    label: 'independent check',
  },
}
