export const glyphs = {
  client: 'M1 2.5H15V13.5H1Z M1 6H15 M4 4.2h.2',
  worker: 'M1.5 10V1.5H11 M5 5H14.5V14.5H5Z M8 8H11.5 M8 11H10',
  lock: 'M3 7H13V15H3Z M5 7V4a3 3 0 0 1 6 0v3 M8 10v2',
  host: 'M1 2H15V8H1Z M1 10H15V15H1Z M4 5H6 M4 12.5H6',
  queue: 'M1 3H15 M1 8H11 M1 13H15 M13 6L15 8L13 10',
  gateway: 'M1 8H6L10 3H15 M6 8L10 13H15 M12 1L15 3L12 5 M12 11L15 13L12 15',
  external: 'M7 3H2V14H13V9 M8 2H14V8 M14 2L7 9',
  person: 'M8 1.5a3 3 0 1 1 0 6a3 3 0 1 1 0 -6 M2 15v-1.5a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4V15Z',
  inside: 'M1 4L8 1L15 4L8 7Z M1 8L8 11L15 8 M1 12L8 15L15 12',
}
const circle = 'M1 6a5 5 0 1 1 10 0a5 5 0 1 1 -10 0'
export const marks = {
  idle: circle,
  running: circle,
  waiting: 'M1 1H4.5V11H1Z M7.5 1H11V11H7.5Z',
  done: 'M1.5 6L4.5 9L11 2.5',
  failed: circle + ' M4.5 4.5L7.5 7.5 M4.5 7.5L7.5 4.5',
}
