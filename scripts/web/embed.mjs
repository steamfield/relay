import { mountArticle } from 'relay-diagrams/bootstrap'
const mounted = mountArticle(document.querySelector('main'))
if (!mounted.ok) document.querySelector('[role=status]').textContent = mounted.diagnostics[0].message
