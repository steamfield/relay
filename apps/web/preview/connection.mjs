/** Talk to the preview server using the token in the URL fragment. */
const restart = 'Run relay preview again and open the new address.'
const disconnected = 'Lost the connection to Relay. Reconnecting…'

async function request(token, path, save) {
  try {
    const headers = { Authorization: 'Bearer ' + token }
    const options = { headers, redirect: 'error' }
    if (save) {
      headers['Content-Type'] = 'application/json'
      options.method = 'PUT'
      options.body = JSON.stringify(save)
    }
    const response = await fetch('/api/' + path, options)
    if (response.status === 401) return { problem: 'This preview expired. ' + restart, expired: true }
    if (response.ok && path === 'changes') return { stream: response.body }
    const body = await response.json()
    if (body.error) return { problem: body.error.message + ' ' + body.error.repair }
    if (save && response.status === 409 && typeof body.markdown === 'string' && body.revision)
      return { conflict: body }
    const valid = path === 'files'
      ? Array.isArray(body.files) && body.files.length
      : typeof body.revision === 'string' && (save || typeof body.markdown === 'string')
    if (response.ok && valid) return body
    return { problem: 'Relay sent an unexpected reply. ' + restart }
  } catch (cause) {
    const message = cause instanceof SyntaxError ? 'Relay sent an unreadable reply.' : 'Could not reach Relay.'
    return { problem: message + ' ' + restart, cause }
  }
}

function readChanges(stream, changed) {
  let pending = ''
  return stream.pipeThrough(new TextDecoderStream()).pipeTo(new WritableStream({
    write(chunk) {
      const lines = (pending + chunk).split('\n')
      pending = lines.pop()
      for (const line of lines) {
        const change = JSON.parse(line)
        if (!change.alive) changed(change)
      }
    },
  }))
}

async function follow(token, changed, status) {
  while (true) {
    const { stream, problem, expired } = await request(token, 'changes')
    if (expired) return status(problem)
    let notice = problem || disconnected
    if (stream) {
      status('')
      changed()
      try {
        await readChanges(stream, changed)
      } catch (cause) {
        if (cause instanceof SyntaxError) notice = 'Relay sent an unreadable change. Reconnecting…'
      }
    }
    status(notice)
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
}

/** Keep the token out of request URLs, including the change stream. */
export function connect(hash) {
  const token = /^#preview\/([\w-]+)$/.exec(hash)?.[1]
  if (!token) return { problem: restart }
  const path = (id) => 'files/' + encodeURIComponent(id)
  return {
    list: () => request(token, 'files'),
    read: (id) => request(token, path(id)),
    save: (id, markdown, base) => request(token, path(id), { markdown, base }),
    follow: (changed, status) => follow(token, changed, status),
  }
}
