// All source and file choices originate in the extension. The panel may only reference current results.
export function matches(expected, actual) {
  return (
    !!expected &&
    !!actual &&
    expected.panel === actual.panel &&
    expected.generation === actual.generation &&
    expected.uri === actual.uri &&
    expected.version === actual.version
  )
}

export function panelTarget(result, message) {
  if (!result || !matches(result.ticket, message?.ticket)) return
  if (message.op === 'problem') {
    if (!Number.isSafeInteger(message.index) || message.index < 0) return
    const range = result.findings[message.index]?.range
    if (range) return { op: 'reveal', range }
    return
  }
  if (
    !['reveal', 'export', 'select'].includes(message.op) ||
    !Number.isSafeInteger(message.root) ||
    message.root < 0
  )
    return
  const view = result.views?.[message.root]?.find((v) => v.scene.path === message.path)
  if (!view) return
  if (message.op === 'reveal') return { op: 'reveal', range: view.declaration }
  const { step } = message
  if (step !== undefined && !view.scene.story?.steps.some((s) => s.id === step)) return
  return { op: message.op, view, step }
}

export function cursorTarget(result, offset) {
  if (!Number.isSafeInteger(offset) || offset < 0) return
  // A view written inside another one comes after it, and its source is the smaller of the two.
  return result?.views?.flat().findLast((v) => v.range.start <= offset && offset < v.range.end)
}

export function revised(text, finding, replacement) {
  const { actual, expected, range } = finding ?? {}
  if (
    !range ||
    typeof text !== 'string' ||
    !actual ||
    !expected?.includes(replacement) ||
    !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(replacement) ||
    text.slice(range.start, range.end) !== actual
  )
    return
  return text.slice(0, range.start) + replacement + text.slice(range.end)
}
