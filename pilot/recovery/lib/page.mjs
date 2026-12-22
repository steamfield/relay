/** Writes the participant page around one figure. Only the figure differs between tools. */

const escaped = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function textSection({ intro, steps }) {
  const items = steps.map(({ caption, body }) => `<li><strong>${escaped(caption)}.</strong> ${escaped(body)}</li>`)
  return `<section id="text">
<h2>In words</h2>
<p>${escaped(intro)}</p>
<ol>
${items.join('\n')}
</ol>
</section>`
}

/**
 * Builds a page from trusted figure markup and the story's shared text.
 *
 * @param assets - Style and script files of the tool, relative to the page.
 */
export function studyPage({ title, figure, text, assets }) {
  const styles = ['assets/page.css', ...assets.styles].map((file) => `<link rel="stylesheet" href="${file}">`)
  const scripts = assets.scripts.map((file) => `<script defer src="${file}"></script>`)
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaped(title)}</title>
${[...styles, ...scripts].join('\n')}
</head>
<body>
<main>
<h1>${escaped(title)}</h1>
<div id="figure">
${figure}
</div>
${textSection(text)}
</main>
</body>
</html>
`
}
