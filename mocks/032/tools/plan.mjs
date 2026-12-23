/** The ten-task plan, and a long one. Disposable. */
import { dark, light } from '../../../dist/render/ink.js'
import { board, figure } from './page.mjs'
import { gantt } from './gantt.mjs'

const keys = ['done', 'active', 'next', 'critical', 'milestone', 'off']
export const plan = {
  from: '2027-01-04', to: '2027-02-14', today: '2027-01-19', keys, label: 'Checkout rebuild, a plan',
  sections: [
    { name: 'Payments', tasks: [
      { name: 'Retry failed charges', from: '2027-01-04', to: '2027-01-08', state: 'done', changes: ['Payments'] },
      { name: 'Move to the new card provider', from: '2027-01-11', to: '2027-01-22', state: 'active', critical: true, changes: ['Payments', 'Card provider'] },
      { name: 'Switch the old one off', from: '2027-01-25', milestone: true, after: 'Move to the new card provider' },
    ] },
    { name: 'Orders', tasks: [
      { name: 'Save carts for later', from: '2027-01-04', to: '2027-01-13', state: 'done', changes: ['Carts'] },
      { name: 'Show delivery dates', from: '2027-01-14', to: '2027-01-27', state: 'active' },
      { name: 'Email order updates', from: '2027-01-28', to: '2027-02-03', state: 'next', after: 'Show delivery dates', changes: ['Orders', 'Email'] },
    ] },
    { name: 'Launch', tasks: [
      { name: 'Test with 20 customers', from: '2027-01-28', to: '2027-02-03', state: 'next', critical: true, after: 'Show delivery dates' },
      { name: 'Write the help pages', from: '2027-02-01', to: '2027-02-05', state: 'next' },
      { name: 'Fix what they find', from: '2027-02-04', to: '2027-02-10', state: 'next', critical: true, after: 'Test with 20 customers' },
      { name: 'Open to everyone', from: '2027-02-11', milestone: true, after: 'Fix what they find' },
    ] },
  ],
}
const ten = (theme, ink) => board('A plan with ten tasks', [
  { size: 'colors', note: 'Desktop, 1088 px column, opened on 19 January', html: figure({ theme, title: 'Checkout rebuild', map: gantt({ ...plan, size: 1088 }, ink) }) },
  { size: 'phone', note: 'Phone, 328 px column', html: figure({ theme, title: 'Checkout rebuild', map: gantt({ ...plan, size: 328, phone: true }, ink) }) },
], theme)
export const sample = ten('light', light)
export const inDark = ten('dark', dark)

const task = (name, from, to, state = 'next', more = {}) => ({ name, from, to, state, ...more })
const year = {
  from: '2027-01-01', to: '2027-09-30', today: '2027-04-14', markers: [{ day: '2027-07-01', name: 'Summer sale' }], label: 'A new shop, a long plan', repeat: true,
  keys: ['done', 'active', 'next', 'critical', 'milestone'],
  sections: [
    { name: 'Getting ready', tasks: [
      task('Interview 30 shoppers', '2027-01-04', '2027-01-22', 'done'),
      task('Agree the budget', '2027-01-25', '2027-01-25', 'done'),
      task('Map the old shop', '2027-01-18', '2027-02-05', 'done'),
      task('Pick the card provider', '2027-02-01', '2027-02-19', 'done'),
      task('Plan signed off', '2027-02-22', undefined, 'done', { milestone: true }),
    ] },
    { name: 'Payments', tasks: [
      task('Retry failed charges', '2027-03-01', '2027-03-12', 'done', { changes: ['Payments'] }),
      task('Move to the new card provider', '2027-03-15', '2027-04-30', 'active', { critical: true, changes: ['Payments', 'Card provider'] }),
      task('Refunds in one click', '2027-05-03', '2027-05-21', 'next', { after: 'Move to the new card provider', changes: ['Paid', 'Refunded'], in: 'Orders' }),
      task('Gift cards', '2027-05-24', '2027-06-18', 'next', { after: 'Refunds in one click' }),
      task('Sales tax for 12 countries', '2027-05-10', '2027-06-25'),
      task('Switch the old provider off', '2027-06-28', undefined, 'next', { milestone: true, after: 'Gift cards' }),
    ] },
    { name: 'Orders and delivery', tasks: [
      task('Save carts for later', '2027-03-01', '2027-03-26', 'done', { changes: ['Carts'] }),
      task('Show delivery dates', '2027-03-29', '2027-05-07', 'active'),
      task('Follow a parcel on a map', '2027-05-10', '2027-06-11', 'next', { after: 'Show delivery dates' }),
      task('Returns collected from the door', '2027-06-14', '2027-07-16', 'next', { after: 'Follow a parcel on a map' }),
      task('Split a large order', '2027-06-14', '2027-07-02'),
      task('Email order updates', '2027-07-05', '2027-07-16', 'next', { changes: ['Orders', 'Email'] }),
    ] },
    { name: 'Warehouse', tasks: [
      task('New label printers', '2027-05-03', '2027-05-14'),
      task('Move the stock list', '2027-05-17', '2027-07-09', 'next', { critical: true, after: 'New label printers' }),
      task('Train the packers', '2027-07-12', '2027-07-12', 'next', { after: 'Move the stock list' }),
      task('Run old and new side by side', '2027-07-13', '2027-07-30', 'next', { after: 'Train the packers' }),
    ] },
    { name: 'Launch', tasks: [
      task('Test with 20 customers', '2027-07-19', '2027-08-13', 'next', { critical: true }),
      task('Write the help pages', '2027-08-02', '2027-08-27'),
      task('Fix what they find', '2027-08-16', '2027-09-10', 'next', { critical: true, after: 'Test with 20 customers' }),
      task('Dress rehearsal', '2027-09-14', '2027-09-14', 'next', { critical: true, after: 'Fix what they find' }),
      task('Open to everyone', '2027-09-21', undefined, 'next', { milestone: true, after: 'Dress rehearsal' }),
    ] },
  ],
}
// On a phone a long plan opens on what is under way. The other sections are one line each.
const folded = { ...year, sections: year.sections.map((s) => ({ ...s, closed: !s.tasks.some((t) => t.state === 'active') })) }
export const long = board('A plan with 26 tasks', [
  { size: 'colors', note: 'Desktop, 1088 px column, 26 tasks over nine months, opened on 14 April', html: figure({ title: 'A new shop', map: gantt({ ...year, size: 1088 }, light) }) },
  { size: 'phone', note: 'Phone, 328 px column, only sections under way are open', html: figure({ title: 'A new shop', map: gantt({ ...folded, size: 328, phone: true }, light) }) },
])
