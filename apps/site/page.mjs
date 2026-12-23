/** Renders example articles and their index inside the installed site project. */
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import { remarkRelay } from 'relay-diagrams/publish'
import remarkRehype from 'remark-rehype'
import stringify from 'rehype-stringify'

const heading = 'Relay examples'

function page(title, content) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="site.css">
<script defer src="mount.js"></script>
</head>
<body>
<p role="status"></p>
${content}
</body>
</html>
`
}

/**
 * Compiles a strict Relay article and returns its page and escaped heading for the index.
 * @throws {Error} When Markdown compilation fails or the example lacks a main heading.
 */
export async function articlePage(name, markdown) {
  const article = await unified()
    .use(remarkParse)
    .use(remarkRelay, { instanceId: name, plainFlowcharts: true })
    .use(remarkRehype)
    .use(stringify)
    .process(markdown)
  const title = String(article).match(/<h1>(.*?)<\/h1>/s)?.[1].replace(/<[^>]+>/g, '')
  if (!title) throw new Error('Expected an example heading.')
  const html = page(title, `<nav><a href="index.html">${heading}</a></nav>
<main class="relay-article" data-theme="auto">${article}</main>`)
  return { title, html }
}

/** Lists each published example by its article heading. */
export function indexPage(links) {
  const items = links.map(({ name, title }) => `<li><a href="${name}.html">${title}</a></li>`)
  return page(heading, `<main><h1>${heading}</h1><ul>${items.join('\n')}</ul></main>`)
}
