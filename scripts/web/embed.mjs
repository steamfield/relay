import { loadPlayers, mountArticle } from '@steamfield/relay/bootstrap'
const article = document.querySelector('main')
const loaded = await loadPlayers(article)
const mounted = mountArticle(article)
const failed = [loaded, mounted].find((result) => !result.ok)
if (failed) document.querySelector('[role=status]').textContent = failed.diagnostics[0].message
