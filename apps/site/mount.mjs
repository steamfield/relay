/** Starts each figure independently and lists failures outside the article. */
import { loadPlayers, mountArticle } from '@steamfield/relay/bootstrap'

function figureTitle(root) {
  const title = root.querySelector('figcaption > strong')
  if (title) return title.textContent
  // Untitled stories list their nodes before the first relationship.
  return root.querySelector('.relay-relations').textContent.split('. ')[0]
}

async function start() {
  const failures = []
  const loaded = await loadPlayers(document.querySelector('main'))
  if (!loaded.ok) failures.push(loaded.diagnostics[0].message)
  for (const root of document.querySelectorAll('main > [data-relay-root], main > figure.relay-figure')) {
    const wrapper = document.createElement('div')
    root.replaceWith(wrapper)
    wrapper.append(root)
    const mounted = mountArticle(wrapper)
    if (!mounted.ok) failures.push(`${figureTitle(root)}: ${mounted.diagnostics[0].message}`)
  }
  document.querySelector('p[role=status]').textContent = failures.join('\n')
}

start()
