/**
 * The two plans of research-archive:mocks/032/gantt.html and gantt-long.html: ten tasks over six weeks, and 26 over nine months.
 * Each has its source, its view, and both layouts with the numbers of the mock. Layout has rules of its own to
 * meet, so the drawings here are for tests of drawing and of the published format.
 *
 * They leave out what the tasks change, so rows are lower than in the mock where it has a "Changes" line. The
 * ten tasks are here a second time with those lines, as `linkedPlan`. Names and dates take one line, as in the
 * mock, though layout measures wider than the browser it was drawn in.
 */
const shared = {
  type: 'gantt',
  path: 'diagram',
  summary: '',
  direction: 'LR',
  story: null,
}
const node = (id, label, group) => ({
  id,
  label,
  shape: 'square',
  group,
  kind: 'service',
  subtitle: '',
  rows: [],
  outside: false,
  inside: null,
  status: false,
  owners: [],
  details: [],
})
const after = (from, to) => ({
  id: from + '>' + to,
  from,
  to,
  label: '',
  style: 'solid',
  weight: 'normal',
  heavy: false,
})
const section = (id, label, nodes) => ({ id, label, nodes, inside: null })
/** Saturday and Sunday of every week, each with the Monday after it. */
const weekends = (saturday, count) =>
  Array.from({ length: count }, (_, week) => {
    const day = (later) => new Date(Date.parse(saturday) + (week * 7 + later) * 864e5).toISOString().slice(0, 10)
    return { from: day(0), to: day(2) }
  })

const outline = (id, y, w, h, headingWidth) => ({
  id,
  x: 1,
  y,
  w,
  h,
  headingX: w === 320 ? 14 : 16,
  headingY: y + 21,
  headingWidth,
})
/** A bar is its left edge and its width. A key date's is 18 wide, the square around its diamond. */
const mark = ([x, w], middle, check) => ({
  bar: { x, y: middle - 9, w, h: 18 },
  ...(check && { check: { x: check, y: middle - 6 } }),
})
/** Name and dates to the left of a strip, on one baseline. It's 30 px high, or 46 with what the task changes. */
const wideRow = (id, y, name, when, bar, check, changes) => {
  const h = changes ? 46 : 30
  return {
    id,
    name: { x: 16, y: y + 20, lines: [name] },
    when: { x: 370, y: y + 20, lines: [when], anchor: 'end' },
    ...(changes && { changes: { x: 16, y: y + 39, lines: [changes] } }),
    strip: { x: 384, y, w: 679, h },
    ...mark(bar, y + h / 2, check),
  }
}
/** A name, lines 18 px apart that say when and what it changes, and the strip under them. */
const phoneRow = (id, y, name, when, bar, check, changes) => {
  const changesY = y + 33 + 18 * when.length
  const strip = { x: 12, y: changesY - 7 + (changes ? 18 : 0), w: 296, h: 28 }
  return {
    id,
    name: { x: 14, y: y + 14, lines: [name] },
    when: { x: 14, y: y + 33, lines: when, anchor: 'start' },
    ...(changes && { changes: { x: 14, y: changesY, lines: [changes] } }),
    strip,
    ...mark(bar, strip.y + 14, check),
  }
}
const piece = (group, top, bottom, open, when, bar, check, status) => ({
  group,
  top,
  bottom,
  open,
  closed: {
    height: 60,
    when: { x: 14, y: top + 47, lines: [when] },
    strip: { x: 12, y: top + 58, w: 296, h: 28 },
    ...mark(bar, top + 72, check),
    ...(status && { status }),
  },
})
/** The whole row of a task, from its name to the end of its strip. */
const box = ({ id, name, strip }, x, titleY) => {
  const y = name.y - titleY
  const h = strip.y + strip.h - y
  return {
    id,
    x,
    y,
    w: strip.x + strip.w - x,
    h,
    titleY,
    lines: name.lines,
    subtitle: [],
    detailY: h,
    details: [],
    rows: [],
  }
}
const wide = ({ height, groups, rows, plan }) => ({
  width: 1088,
  height,
  solves: 0,
  boxes: rows.map((row) => box(row, 14, 20)),
  routes: [],
  groups,
  plan: { left: 384, right: 1063, ...plan, rows },
})
const phone = ({ height, groups, rows, plan }) => ({
  width: 328,
  height,
  solves: 0,
  boxes: rows.map((row) => box(row, 12, 14)),
  routes: [],
  groups,
  plan: { left: 12, right: 308, ...plan, rows },
})
/** The prepared diagram, as drawing and the checks get it. */
const scene = (view, wide, compact) => ({
  ...view,
  version: 1,
  metrics: 'system-1',
  layouts: { wide, compact },
  focus: [],
  transcript: [],
})

const tenSource = `gantt
  title Checkout rebuild
  dateFormat YYYY-MM-DD
  excludes weekends

  section Payments
  Retry failed charges          :done, retries, 2027-01-04, 5d
  Move to the new card provider :active, crit, provider, 2027-01-11, 10d
  Switch the old one off        :milestone, old, after provider, 0d

  section Orders
  Save carts for later          :done, carts, 2027-01-04, 8d
  Show delivery dates           :active, dates, 2027-01-14, 10d
  Email order updates           :email, after dates, 5d

  section Launch
  Test with 20 customers        :crit, test, after dates, 5d
  Write the help pages          :help, 2027-02-01, 5d
  Fix what they find            :crit, fix, after test, 5d
  Open to everyone              :milestone, open, after fix, 0d
`

const tenView = {
  ...shared,
  title: 'Checkout rebuild',
  nodes: [
    node('retries', 'Retry failed charges', 'section 1'),
    node('provider', 'Move to the new card provider', 'section 1'),
    node('old', 'Switch the old one off', 'section 1'),
    node('carts', 'Save carts for later', 'section 2'),
    node('dates', 'Show delivery dates', 'section 2'),
    node('email', 'Email order updates', 'section 2'),
    node('test', 'Test with 20 customers', 'section 3'),
    node('help', 'Write the help pages', 'section 3'),
    node('fix', 'Fix what they find', 'section 3'),
    node('open', 'Open to everyone', 'section 3'),
  ],
  edges: [
    after('provider', 'old'),
    after('dates', 'email'),
    after('dates', 'test'),
    after('test', 'fix'),
    after('fix', 'open'),
  ],
  groups: [
    section('section 1', 'Payments', ['retries', 'provider', 'old']),
    section('section 2', 'Orders', ['carts', 'dates', 'email']),
    section('section 3', 'Launch', ['test', 'help', 'fix', 'open']),
  ],
  plan: {
    tasks: [
      { id: 'retries', from: '2027-01-04', to: '2027-01-09', status: 'done' },
      { id: 'provider', from: '2027-01-11', to: '2027-01-23', status: 'active', critical: true },
      { id: 'old', from: '2027-01-25', to: '2027-01-25', milestone: true },
      { id: 'carts', from: '2027-01-04', to: '2027-01-14', status: 'done' },
      { id: 'dates', from: '2027-01-14', to: '2027-01-28', status: 'active' },
      { id: 'email', from: '2027-01-28', to: '2027-02-04' },
      { id: 'test', from: '2027-01-28', to: '2027-02-04', critical: true },
      { id: 'help', from: '2027-02-01', to: '2027-02-06' },
      { id: 'fix', from: '2027-02-04', to: '2027-02-11', critical: true },
      { id: 'open', from: '2027-02-11', to: '2027-02-11', milestone: true },
    ],
    off: weekends('2027-01-02', 9),
  },
}

const tenWide = wide({
  height: 607,
  groups: [
    outline('section 1', 44, 1077, 154, 74),
    outline('section 2', 219, 1077, 154, 51),
    outline('section 3', 394, 1077, 192, 54),
  ],
  rows: [
    wideRow('retries', 78, 'Retry failed charges', '4 to 8 Jan', [385, 79], 419),
    wideRow('provider', 116, 'Move to the new card provider', '11 to 22 Jan', [498, 192]),
    wideRow('old', 154, 'Switch the old one off', '25 Jan', [723, 18]),
    wideRow('carts', 253, 'Save carts for later', '4 to 13 Jan', [385, 160], 459),
    wideRow('dates', 291, 'Show delivery dates', '14 to 27 Jan', [547, 224]),
    wideRow('email', 329, 'Email order updates', '28 Jan to 3 Feb', [773, 111]),
    wideRow('test', 428, 'Test with 20 customers', '28 Jan to 3 Feb', [773, 111]),
    wideRow('help', 466, 'Write the help pages', '1 to 5 Feb', [838, 79]),
    wideRow('fix', 504, 'Fix what they find', '4 to 10 Feb', [886, 111]),
    wideRow('open', 542, 'Open to everyone', '11 Feb', [997, 18]),
  ],
  plan: {
    first: '2027-01-04',
    last: '2027-02-15',
    dates: [
      { x: 384, label: '4 Jan 2027' },
      { x: 497, label: '11 Jan' },
      { x: 610, label: '18 Jan' },
      { x: 724, label: '25 Jan' },
      { x: 837, label: '1 Feb' },
      { x: 950, label: '8 Feb' },
    ],
    datesY: 14,
    todayY: 34,
    markers: [],
    off: [{ x: 465, w: 32 }, { x: 578, w: 32 }, { x: 691, w: 33 }, { x: 804, w: 33 }, { x: 918, w: 32 }, { x: 1031, w: 32 }],
  },
})

const tenPhone = phone({
  height: 1168,
  groups: [
    outline('section 1', 46, 320, 322, 74),
    outline('section 2', 384, 320, 322, 51),
    outline('section 3', 722, 320, 430, 54),
  ],
  rows: [
    phoneRow('retries', 84, 'Retry failed charges', ['4 to 8 January, done'], [13, 33], 24),
    phoneRow('provider', 174, 'Move to the new card provider', ['11 to 22 January, under way'], [62, 83]),
    phoneRow('old', 264, 'Switch the old one off', [
      '25 January, after Move to the new card',
      'provider',
    ], [155, 18]),
    phoneRow('carts', 422, 'Save carts for later', ['4 to 13 January, done'], [13, 68], 41),
    phoneRow('dates', 512, 'Show delivery dates', ['14 to 27 January, under way'], [83, 97]),
    phoneRow('email', 602, 'Email order updates', [
      '28 January to 3 February, after Show',
      'delivery dates',
    ], [182, 47]),
    phoneRow('test', 760, 'Test with 20 customers', [
      '28 January to 3 February, after Show',
      'delivery dates',
    ], [182, 47]),
    phoneRow('help', 868, 'Write the help pages', ['1 to 5 February'], [210, 34]),
    phoneRow('fix', 958, 'Fix what they find', [
      '4 to 10 February, after Test with 20',
      'customers',
    ], [231, 48]),
    phoneRow('open', 1066, 'Open to everyone', ['11 February, after Fix what they find'], [274, 18]),
  ],
  plan: {
    first: '2027-01-04',
    last: '2027-02-15',
    dates: [
      { x: 12, label: '4 Jan 2027' },
      { x: 111, label: '18 Jan' },
      { x: 209, label: '1 Feb' },
    ],
    datesY: 14,
    todayY: 34,
    markers: [],
    off: [{ x: 47, w: 14 }, { x: 97, w: 14 }, { x: 146, w: 14 }, { x: 195, w: 14 }, { x: 245, w: 14 }, { x: 294, w: 14 }],
  },
})

/** Ten tasks in three sections. */
export const plan = {
  source: tenSource,
  view: tenView,
  wide: tenWide,
  phone: tenPhone,
  scene: scene(tenView, tenWide, tenPhone),
}

const linkedSource = `${tenSource}
  %%@relay 1
  %%@view plan
  %%@changes retries shop.payments
  %%@changes provider shop.payments shop.bank
  %%@changes carts shop.carts
  %%@changes email mail.orders mail.sender
`

const payments = { id: 'payments', name: 'Payments' }
const [retries, provider, old, carts, dates, email, ...launch] = tenView.plan.tasks
const linkedView = {
  ...tenView,
  path: 'plan',
  plan: {
    ...tenView.plan,
    tasks: [
      {
        ...retries,
        changes: { view: 'shop', parts: [payments], paths: [{ path: 'shop.payments', name: 'Payments' }] },
      },
      {
        ...provider,
        changes: {
          view: 'shop',
          parts: [payments, { id: 'bank', name: 'Card provider' }],
          paths: [{ path: 'shop.payments', name: 'Payments' }, { path: 'shop.bank', name: 'Card provider' }],
        },
      },
      old,
      {
        ...carts,
        changes: {
          view: 'shop',
          parts: [{ id: 'carts', name: 'Carts' }],
          paths: [{ path: 'shop.carts', name: 'Carts' }],
        },
      },
      dates,
      {
        ...email,
        changes: {
          view: 'mail',
          parts: [{ id: 'orders', name: 'Orders' }, { id: 'sender', name: 'Email' }],
          paths: [{ path: 'mail.orders', name: 'Orders' }, { path: 'mail.sender', name: 'Email' }],
        },
      },
      ...launch,
    ],
  },
}

const linkedWide = wide({
  height: 671,
  groups: [
    outline('section 1', 44, 1077, 186, 74),
    outline('section 2', 251, 1077, 186, 51),
    outline('section 3', 458, 1077, 192, 54),
  ],
  rows: [
    wideRow('retries', 78, 'Retry failed charges', '4 to 8 Jan', [385, 79], 419, 'Changes Payments'),
    wideRow('provider', 132, 'Move to the new card provider', '11 to 22 Jan', [498, 192], undefined,
      'Changes Payments and Card provider'),
    wideRow('old', 186, 'Switch the old one off', '25 Jan', [723, 18]),
    wideRow('carts', 285, 'Save carts for later', '4 to 13 Jan', [385, 160], 459, 'Changes Carts'),
    wideRow('dates', 339, 'Show delivery dates', '14 to 27 Jan', [547, 224]),
    wideRow('email', 377, 'Email order updates', '28 Jan to 3 Feb', [773, 111], undefined, 'Changes Orders and Email'),
    wideRow('test', 492, 'Test with 20 customers', '28 Jan to 3 Feb', [773, 111]),
    wideRow('help', 530, 'Write the help pages', '1 to 5 Feb', [838, 79]),
    wideRow('fix', 568, 'Fix what they find', '4 to 10 Feb', [886, 111]),
    wideRow('open', 606, 'Open to everyone', '11 Feb', [997, 18]),
  ],
  plan: tenWide.plan,
})

const linkedPhone = phone({
  height: 1240,
  groups: [
    outline('section 1', 46, 320, 358, 74),
    outline('section 2', 420, 320, 358, 51),
    outline('section 3', 794, 320, 430, 54),
  ],
  rows: [
    phoneRow('retries', 84, 'Retry failed charges', ['4 to 8 January, done'], [13, 33], 24, 'Changes Payments'),
    phoneRow('provider', 192, 'Move to the new card provider', ['11 to 22 January, under way'], [62, 83], undefined,
      'Changes Payments and Card provider'),
    phoneRow('old', 300, 'Switch the old one off', [
      '25 January, after Move to the new card',
      'provider',
    ], [155, 18]),
    phoneRow('carts', 458, 'Save carts for later', ['4 to 13 January, done'], [13, 68], 41, 'Changes Carts'),
    phoneRow('dates', 566, 'Show delivery dates', ['14 to 27 January, under way'], [83, 97]),
    phoneRow('email', 656, 'Email order updates', [
      '28 January to 3 February, after Show',
      'delivery dates',
    ], [182, 47], undefined, 'Changes Orders and Email'),
    phoneRow('test', 832, 'Test with 20 customers', [
      '28 January to 3 February, after Show',
      'delivery dates',
    ], [182, 47]),
    phoneRow('help', 940, 'Write the help pages', ['1 to 5 February'], [210, 34]),
    phoneRow('fix', 1030, 'Fix what they find', [
      '4 to 10 February, after Test with 20',
      'customers',
    ], [231, 48]),
    phoneRow('open', 1138, 'Open to everyone', ['11 February, after Fix what they find'], [274, 18]),
  ],
  plan: tenPhone.plan,
})

/**
 * The ten tasks, four of them with what they change. `ties` is what publishing gives its figure: three tasks lead
 * to the shop, and the fourth to a diagram that couldn't be drawn.
 */
export const linkedPlan = {
  source: linkedSource,
  view: linkedView,
  wide: linkedWide,
  phone: linkedPhone,
  scene: scene(linkedView, linkedWide, linkedPhone),
  ties: {
    links: [
      { task: 'retries', to: 'shop', figureId: 'shop-v0' },
      { task: 'provider', to: 'shop', figureId: 'shop-v0' },
      { task: 'carts', to: 'shop', figureId: 'shop-v0' },
      { task: 'email', to: 'mail' },
    ],
  },
}

const longSource = `gantt
  title A new shop
  dateFormat YYYY-MM-DD
  excludes weekends
  Summer sale                   :vert, sale, 2027-07-01, 0d

  section Getting ready
  Interview 30 shoppers         :done, interviews, 2027-01-04, 15d
  Agree the budget              :done, budget, 2027-01-25, 1d
  Map the old shop              :done, map, 2027-01-18, 15d
  Pick the card provider        :done, pick, 2027-02-01, 15d
  Plan signed off               :done, milestone, signed, 2027-02-22, 0d

  section Payments
  Retry failed charges          :done, retries, 2027-03-01, 10d
  Move to the new card provider :active, crit, provider, 2027-03-15, 35d
  Refunds in one click          :refunds, after provider, 15d
  Gift cards                    :gifts, after refunds, 20d
  Sales tax for 12 countries    :tax, 2027-05-10, 35d
  Switch the old provider off   :milestone, old, after gifts tax, 0d

  section Orders and delivery
  Save carts for later          :done, carts, 2027-03-01, 20d
  Show delivery dates           :active, dates, 2027-03-29, 30d
  Follow a parcel on a map      :parcel, after dates, 25d
  Returns collected from the door :returns, after parcel, 25d
  Split a large order           :split, 2027-06-14, 15d
  Email order updates           :email, 2027-07-05, 10d

  section Warehouse
  New label printers            :printers, 2027-05-03, 10d
  Move the stock list           :crit, stock, after printers, 40d
  Train the packers             :train, after stock, 1d
  Run old and new side by side  :both, after train, 14d

  section Launch
  Test with 20 customers        :crit, test, 2027-07-19, 20d
  Write the help pages          :help, 2027-08-02, 20d
  Fix what they find            :crit, fix, after test, 20d
  Dress rehearsal               :crit, rehearsal, 2027-09-14, 1d
  Open to everyone              :milestone, open, 2027-09-21, 0d
`

const longView = {
  ...shared,
  title: 'A new shop',
  nodes: [
    node('interviews', 'Interview 30 shoppers', 'section 1'),
    node('budget', 'Agree the budget', 'section 1'),
    node('map', 'Map the old shop', 'section 1'),
    node('pick', 'Pick the card provider', 'section 1'),
    node('signed', 'Plan signed off', 'section 1'),
    node('retries', 'Retry failed charges', 'section 2'),
    node('provider', 'Move to the new card provider', 'section 2'),
    node('refunds', 'Refunds in one click', 'section 2'),
    node('gifts', 'Gift cards', 'section 2'),
    node('tax', 'Sales tax for 12 countries', 'section 2'),
    node('old', 'Switch the old provider off', 'section 2'),
    node('carts', 'Save carts for later', 'section 3'),
    node('dates', 'Show delivery dates', 'section 3'),
    node('parcel', 'Follow a parcel on a map', 'section 3'),
    node('returns', 'Returns collected from the door', 'section 3'),
    node('split', 'Split a large order', 'section 3'),
    node('email', 'Email order updates', 'section 3'),
    node('printers', 'New label printers', 'section 4'),
    node('stock', 'Move the stock list', 'section 4'),
    node('train', 'Train the packers', 'section 4'),
    node('both', 'Run old and new side by side', 'section 4'),
    node('test', 'Test with 20 customers', 'section 5'),
    node('help', 'Write the help pages', 'section 5'),
    node('fix', 'Fix what they find', 'section 5'),
    node('rehearsal', 'Dress rehearsal', 'section 5'),
    node('open', 'Open to everyone', 'section 5'),
  ],
  edges: [
    after('provider', 'refunds'),
    after('refunds', 'gifts'),
    after('gifts', 'old'),
    after('tax', 'old'),
    after('dates', 'parcel'),
    after('parcel', 'returns'),
    after('printers', 'stock'),
    after('stock', 'train'),
    after('train', 'both'),
    after('test', 'fix'),
  ],
  groups: [
    section('section 1', 'Getting ready', ['interviews', 'budget', 'map', 'pick', 'signed']),
    section('section 2', 'Payments', ['retries', 'provider', 'refunds', 'gifts', 'tax', 'old']),
    section('section 3', 'Orders and delivery', ['carts', 'dates', 'parcel', 'returns', 'split', 'email']),
    section('section 4', 'Warehouse', ['printers', 'stock', 'train', 'both']),
    section('section 5', 'Launch', ['test', 'help', 'fix', 'rehearsal', 'open']),
  ],
  plan: {
    tasks: [
      { id: 'interviews', from: '2027-01-04', to: '2027-01-23', status: 'done' },
      { id: 'budget', from: '2027-01-25', to: '2027-01-26', status: 'done' },
      { id: 'map', from: '2027-01-18', to: '2027-02-06', status: 'done' },
      { id: 'pick', from: '2027-02-01', to: '2027-02-20', status: 'done' },
      { id: 'signed', from: '2027-02-22', to: '2027-02-22', status: 'done', milestone: true },
      { id: 'retries', from: '2027-03-01', to: '2027-03-13', status: 'done' },
      { id: 'provider', from: '2027-03-15', to: '2027-05-01', status: 'active', critical: true },
      { id: 'refunds', from: '2027-05-03', to: '2027-05-22' },
      { id: 'gifts', from: '2027-05-24', to: '2027-06-19' },
      { id: 'tax', from: '2027-05-10', to: '2027-06-26' },
      { id: 'old', from: '2027-06-28', to: '2027-06-28', milestone: true },
      { id: 'carts', from: '2027-03-01', to: '2027-03-27', status: 'done' },
      { id: 'dates', from: '2027-03-29', to: '2027-05-08', status: 'active' },
      { id: 'parcel', from: '2027-05-10', to: '2027-06-12' },
      { id: 'returns', from: '2027-06-14', to: '2027-07-17' },
      { id: 'split', from: '2027-06-14', to: '2027-07-03' },
      { id: 'email', from: '2027-07-05', to: '2027-07-17' },
      { id: 'printers', from: '2027-05-03', to: '2027-05-15' },
      { id: 'stock', from: '2027-05-17', to: '2027-07-10', critical: true },
      { id: 'train', from: '2027-07-12', to: '2027-07-13' },
      { id: 'both', from: '2027-07-13', to: '2027-07-31' },
      { id: 'test', from: '2027-07-19', to: '2027-08-14', critical: true },
      { id: 'help', from: '2027-08-02', to: '2027-08-28' },
      { id: 'fix', from: '2027-08-16', to: '2027-09-11', critical: true },
      { id: 'rehearsal', from: '2027-09-14', to: '2027-09-15', critical: true },
      { id: 'open', from: '2027-09-21', to: '2027-09-21', milestone: true },
    ],
    markers: [{ label: 'Summer sale', at: '2027-07-01' }],
    off: weekends('2027-01-02', 39),
  },
}

const longWide = wide({
  height: 1371,
  groups: [
    outline('section 1', 64, 1077, 230, 103),
    outline('section 2', 315, 1077, 268, 74),
    outline('section 3', 604, 1077, 268, 147),
    outline('section 4', 893, 1077, 192, 84),
    outline('section 5', 1106, 1077, 230, 54),
  ],
  rows: [
    wideRow('interviews', 98, 'Interview 30 shoppers', '4 to 22 Jan', [392, 46], 409),
    wideRow('budget', 136, 'Agree the budget', '25 Jan', [445, 8], 458),
    wideRow('map', 174, 'Map the old shop', '18 Jan to 5 Feb', [427, 46], 444),
    wideRow('pick', 212, 'Pick the card provider', '1 to 19 Feb', [462, 45], 479),
    wideRow('signed', 250, 'Plan signed off', '22 Feb', [506, 18], 529),
    wideRow('retries', 349, 'Retry failed charges', '1 to 12 Mar', [532, 28], 540),
    wideRow('provider', 387, 'Move to the new card provider', '15 Mar to 30 Apr', [567, 114]),
    wideRow('refunds', 425, 'Refunds in one click', '3 to 21 May', [688, 46]),
    wideRow('gifts', 463, 'Gift cards', '24 May to 18 June', [741, 62]),
    wideRow('tax', 501, 'Sales tax for 12 countries', '10 May to 25 June', [706, 115]),
    wideRow('old', 539, 'Switch the old provider off', '28 June', [819, 18]),
    wideRow('carts', 638, 'Save carts for later', '1 to 26 Mar', [532, 62], 557),
    wideRow('dates', 676, 'Show delivery dates', '29 Mar to 7 May', [601, 98]),
    wideRow('parcel', 714, 'Follow a parcel on a map', '10 May to 11 June', [706, 80]),
    wideRow('returns', 752, 'Returns collected from the door', '14 June to 16 July', [793, 80]),
    wideRow('split', 790, 'Split a large order', '14 June to 2 July', [793, 45]),
    wideRow('email', 828, 'Email order updates', '5 to 16 July', [845, 28]),
    wideRow('printers', 927, 'New label printers', '3 to 14 May', [688, 28]),
    wideRow('stock', 965, 'Move the stock list', '17 May to 9 July', [723, 133]),
    wideRow('train', 1003, 'Train the packers', '12 July', [863, 8]),
    wideRow('both', 1041, 'Run old and new side by side', '13 to 30 July', [865, 43]),
    wideRow('test', 1140, 'Test with 20 customers', '19 July to 13 Aug', [880, 63]),
    wideRow('help', 1178, 'Write the help pages', '2 to 27 Aug', [915, 62]),
    wideRow('fix', 1216, 'Fix what they find', '16 Aug to 10 Sept', [950, 62]),
    wideRow('rehearsal', 1254, 'Dress rehearsal', '14 Sept', [1022, 8]),
    wideRow('open', 1292, 'Open to everyone', '21 Sept', [1030, 18]),
  ],
  plan: {
    first: '2027-01-01',
    last: '2027-10-01',
    dates: [
      { x: 384, label: 'Jan 2027' },
      { x: 461, label: 'Feb' },
      { x: 531, label: 'Mar' },
      { x: 608, label: 'Apr' },
      { x: 682, label: 'May' },
      { x: 760, label: 'June' },
      { x: 834, label: 'July' },
      { x: 911, label: 'Aug' },
      { x: 988, label: 'Sept' },
    ],
    datesY: 14,
    datesBelowY: 1365,
    todayY: 54,
    markers: [{ x: 835, label: { x: 840, y: 34, text: 'Summer sale', anchor: 'start' } }],
    off: [],
  },
})

const longPhone = phone({
  height: 2778,
  groups: [
    outline('section 1', 66, 320, 484, 103),
    outline('section 2', 566, 320, 628, 74),
    outline('section 3', 1210, 320, 610, 147),
    outline('section 4', 1836, 320, 394, 84),
    outline('section 5', 2246, 320, 502, 54),
  ],
  rows: [
    phoneRow('interviews', 104, 'Interview 30 shoppers', ['4 to 22 January, done'], [16, 19], 40),
    phoneRow('budget', 194, 'Agree the budget', ['25 January, done'], [39, 8], 52),
    phoneRow('map', 284, 'Map the old shop', ['18 January to 5 February, done'], [31, 19], 55),
    phoneRow('pick', 374, 'Pick the card provider', ['1 to 19 February, done'], [47, 18], 70),
    phoneRow('signed', 464, 'Plan signed off', ['22 February, done'], [60, 18], 83),
    phoneRow('retries', 604, 'Retry failed charges', ['1 to 12 March, done'], [77, 11], 93),
    phoneRow('provider', 694, 'Move to the new card provider', ['15 March to 30 April, under way'], [92, 49]),
    phoneRow('refunds', 784, 'Refunds in one click', [
      '3 to 21 May, after Move to the new card',
      'provider',
    ], [145, 19]),
    phoneRow('gifts', 892, 'Gift cards', ['24 May to 18 June, after Refunds in one', 'click'], [168, 26]),
    phoneRow('tax', 1000, 'Sales tax for 12 countries', ['10 May to 25 June'], [153, 49]),
    phoneRow('old', 1090, 'Switch the old provider off', [
      '28 June, after Gift cards and Sales tax for',
      '12 countries',
    ], [197, 18]),
    phoneRow('carts', 1248, 'Save carts for later', ['1 to 26 March, done'], [77, 26], 84),
    phoneRow('dates', 1338, 'Show delivery dates', ['29 March to 7 May, under way'], [107, 42]),
    phoneRow('parcel', 1428, 'Follow a parcel on a map', ['10 May to 11 June, after Show delivery', 'dates'], [153, 34]),
    phoneRow('returns', 1536, 'Returns collected from the door', [
      '14 June to 16 July, after Follow a parcel on',
      'a map',
    ], [191, 34]),
    phoneRow('split', 1644, 'Split a large order', ['14 June to 2 July'], [191, 18]),
    phoneRow('email', 1734, 'Email order updates', ['5 to 16 July'], [214, 11]),
    phoneRow('printers', 1874, 'New label printers', ['3 to 14 May'], [145, 11]),
    phoneRow('stock', 1964, 'Move the stock list', ['17 May to 9 July, after New label printers'], [160, 57]),
    phoneRow('train', 2054, 'Train the packers', ['12 July, after Move the stock list'], [221, 8]),
    phoneRow('both', 2144, 'Run old and new side by side', ['13 to 30 July, after Train the packers'], [222, 18]),
    phoneRow('test', 2284, 'Test with 20 customers', ['19 July to 13 August'], [229, 26]),
    phoneRow('help', 2374, 'Write the help pages', ['2 to 27 August'], [244, 26]),
    phoneRow('fix', 2464, 'Fix what they find', [
      '16 August to 10 September, after Test with',
      '20 customers',
    ], [259, 26]),
    phoneRow('rehearsal', 2572, 'Dress rehearsal', ['14 September'], [291, 8]),
    phoneRow('open', 2662, 'Open to everyone', ['21 September'], [289, 18]),
  ],
  plan: {
    first: '2027-01-01',
    last: '2027-10-01',
    dates: [
      { x: 12, label: 'Jan 2027' },
      { x: 142, label: 'May' },
      { x: 208, label: 'July' },
      { x: 275, label: 'Sept' },
    ],
    datesY: 14,
    datesBelowY: 2772,
    todayY: 54,
    markers: [{ x: 209, label: { x: 214, y: 34, text: 'Summer sale', anchor: 'start' } }],
    off: [],
    sections: [
      piece('section 1', 66, 566, false, '5 tasks, all done, 4 January to 22 February', [16, 52], 36, 'done'),
      piece('section 2', 566, 1210, true, '6 tasks, 1 March to 28 June', [77, 128], undefined, 'active'),
      piece('section 3', 1210, 1836, true, '6 tasks, 1 March to 16 July', [77, 148], undefined, 'active'),
      piece('section 4', 1836, 2246, false, '4 tasks, 3 May to 30 July', [145, 95]),
      piece('section 5', 2246, 2758, false, '5 tasks, 19 July to 21 September', [229, 68]),
    ],
  },
})

/** 26 tasks in five sections and a marker, which a phone shows in sections that open. */
export const longPlan = {
  source: longSource,
  view: longView,
  wide: longWide,
  phone: longPhone,
  scene: scene(longView, longWide, longPhone),
}
