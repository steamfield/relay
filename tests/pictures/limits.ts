/** Mermaid sources at the count limits, with names of 80 characters. */
const list = (count: number, item: (n: number) => string | number, separator = '\n') =>
  Array.from({ length: count }, (_, i) => item(i + 1)).join(separator)
const name = (n: number) => String(n).padStart(80, 'W')
const days = list(60, (n) => '"' + name(n) + '"', ', ')
const bars = list(8, (week) => `bar "Week ${week}" [${list(60, (day) => week * day, ', ')}]`)
const periods = list(40, (n) => {
  const section = n % 2 ? 'section ' + name((n + 1) / 2) + '\n' : ''
  return section + name(n) + list(3, (i) => ' : ' + name(3 * (n - 1) + i), '')
})
const commits = list(100, (n) => {
  const branch = n % 9 === 1 && n > 1 ? 'branch ' + name(n) + '\n' : ''
  return branch + `commit id:"${name(n)}" tag:"${name(n)}"`
})

/** Each source is one fence body, without Relay commands. */
export const largest = {
  pie: 'pie\n' + list(24, (n) => `"${name(n)}" : ${n}`),
  xychart: `xychart\nx-axis [${days}]\n${bars}`,
  mindmap: 'mindmap\n' + name(1) + '\n' + list(59, (n) => '  ' + name(n + 1)),
  timeline: 'timeline\n' + periods,
  gitGraph: 'gitGraph\n' + commits,
}

/** All 480 bars with short day names for the camera comparison. */
export const fullWeeks = `xychart\nx-axis [${list(60, (n) => 'Day' + n, ', ')}]\n${bars}`
