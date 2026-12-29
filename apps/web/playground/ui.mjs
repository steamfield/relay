/** Playground controls, editor highlighting and clipboard feedback. */
const icon = (path) => `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor"
 stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
const copy = icon('M7 7 h10 v10 H7 z M3 13 V3 H13')
const downloadIcon = icon('M10 2 v11 m-4 -4 4 4 4 -4 M3 13 v4 h14 v-4')
const edit = icon('M3 17 l4-1 10-10 -3-3 L4 13 z M12 5 l3 3')
const sidebar = icon('M3 4 h14 v12 H3 z M8 4 v12')
const chevron = icon('M6 8 l4 4 4-4')

/** The editor and preview panels. */
export const markup = `
<div class="pg-switch" role="group" aria-label="Editor panels">
  <button data-pg="sourceTab" aria-pressed="true">Source</button>
  <button data-pg="paletteTab" aria-pressed="false">Colors</button>
  <button data-pg="previewTab" aria-pressed="false">Preview</button>
</div>
<section class="pg-palette" data-pg="panel" aria-label="Colors" hidden></section>
<section class="pg-edit" aria-label="Source">
  <div class="pg-bar">
    <strong>${icon('M6 5 l-5 5 5 5 M14 5 l5 5 -5 5 M12 2 l-4 16')}<span data-pg="kind">Markdown</span></strong>
    <button data-pg="cancel" hidden>Cancel</button>
    <button data-pg="apply" hidden class="pg-primary">Apply</button>
    <button data-pg="save" title="Download Markdown" aria-label="Download Markdown">${downloadIcon}</button>
    <button data-pg="copy">${copy}<span data-pg="copyLabel">Copy Markdown</span></button>
    <button data-pg="link">Copy link</button>
  </div>
  <div class="pg-code">
    <div class="pg-lines" aria-hidden="true"><div data-pg="numbers"></div></div>
    <div class="pg-buffer">
      <pre aria-hidden="true" data-pg="colors"></pre>
      <textarea aria-label="Diagram source" data-pg="input" wrap="off" spellcheck="false"
        autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="Paste Markdown or a Mermaid diagram…"></textarea>
    </div>
  </div>
  <div class="pg-issues" data-pg="issues" hidden></div>
  <div class="pg-foot"><span role="status" data-pg="status"></span><span data-pg="position"></span></div>
</section>
<section class="pg-view" aria-label="Diagram preview">
  <div class="pg-bar">
    <button data-pg="expand" aria-pressed="false">${sidebar}<span data-pg="expandLabel">Hide source</span></button>
    <button data-pg="parts" aria-expanded="false" disabled>Edit parts</button>
    <button data-pg="edit">${edit}Edit this view</button>
    <button data-pg="explain" aria-label="Copy explanation" title="Copy explanation">${icon('M5 4 h10 v12 H5 z M8 2 h4 v4 H8 z M8 9 h4 M8 12 h4')}</button>
    <span class="pg-split">
      <button data-pg="svg" class="pg-primary">${downloadIcon}Download SVG</button>
      <button data-pg="choose" class="pg-primary" popovertarget="pg-downloads" aria-label="Choose a size to download"
        title="Choose a size">${chevron}</button>
    </span>
    <div class="pg-menu" id="pg-downloads" data-pg="menu" popover role="group" aria-label="Download SVG">
      <button data-pg="svgDesktop"><span>Desktop</span><small></small></button>
      <button data-pg="svgPhone"><span>Phone</span><small></small></button>
      <button data-pg="svgBoth"><span>Both sizes</span><small>2 files</small></button>
    </div>
  </div>
  <div class="pg-export"><span data-pg="still"></span><select data-pg="jump" aria-label="Preview contents" hidden></select><button data-pg="single" hidden>Copy this view</button></div>
  <section class="pg-parts" data-pg="tools" aria-label="Edit parts" hidden></section>
  <div class="pg-canvas" data-pg="canvas"><div class="pg-article" data-pg="article"></div></div>
  <div class="pg-size">
    <div data-pg="sizes" role="group" aria-label="Preview size">
      <button value="auto" title="As wide as this pane">Auto</button>
      <button value="desktop" title="As on a desktop page">Desktop</button>
      <button value="phone" title="As on a phone">Phone</button>
    </div>
    <div role="group" aria-label="Zoom">
      <button data-pg="zoomOut" aria-label="Zoom out" title="Zoom out">${icon('M5 10 h10')}</button>
      <button data-pg="zoomFit" title="Zoom to fit"></button>
      <button data-pg="zoomIn" aria-label="Zoom in" title="Zoom in">${icon('M5 10 h10 M10 5 v10')}</button>
    </div>
  </div>
</section>
<div class="pg-notice" role="status" data-pg="notice" hidden></div>
<dialog class="pg-fallback" data-pg="dialog" aria-label="Copy text">
  <p>Clipboard unavailable. Select the text and copy it manually.</p>
  <textarea aria-label="Text to copy" readonly data-pg="manual"></textarea><form method="dialog"><button>Close</button></form>
</dialog>`

/** Makes a button for an editor action. */
export function button(text, callback) {
  const el = document.createElement('button')
  el.textContent = text
  el.onclick = callback
  return el
}

/** Highlights the text behind the editable textarea without parsing author HTML. */
export function highlight({ numbers, input, colors }) {
  const text = input.value
  const count = (text.match(/\n/g)?.length ?? 0) + 1
  // Keep very large documents editable without building a second document-sized DOM.
  const plain = count > 5000 || text.length > 65536
  input.classList.toggle('pg-plain', plain)
  numbers.textContent = plain ? '' : Array.from({ length: count }, (_, i) => i + 1).join('\n')
  colors.replaceChildren()
  if (plain) return
  const tokens =
    /%%@[\w]+|^[ \t]*(?:`{3,}|~{3,}|#{1,6} ).*|"(?:[^"\n]*)"|^[ \t]*section\b|\b(?:graph|flowchart|gantt|pie|xychart(?:-beta)?|mindmap|timeline|gitGraph|(?:sequence|er)Diagram|(?:state|class)Diagram(?:-v2)?|subgraph|end)\b|-->|==>|-\.->|->/gm
  const fragment = document.createDocumentFragment()
  let at = 0
  for (const match of text.matchAll(tokens)) {
    const value = match[0]
    fragment.append(text.slice(at, match.index))
    const token = document.createElement('span')
    token.className = value.startsWith('"') ? 'pg-string' : 'pg-key'
    token.textContent = value
    fragment.append(token)
    at = match.index + value.length
  }
  fragment.append(text.slice(at) + '\n')
  colors.append(fragment)
}

/** Describes the opening position and any Mermaid fences left out of a copied link. */
export function linkNotice(title, step, total, omitted) {
  let message = 'Link copied.'
  const name = step && step[0].toUpperCase() + step.slice(1).replaceAll('_', ' ')
  if (title || name)
    message += ' It opens' + (title ? ' on ' + title : '') + (name ? ' at “' + name + '”' : '') + '.'
  if (omitted.length) {
    const left = omitted.map(({ type, line }) => (type || 'Diagram') + ' on line ' + line)
    message += ` It holds ${total - omitted.length} of ${total} diagrams. Left out: ${left.join(', ')}.`
  } else if (!title && !name) message += ' It holds the diagrams, not the text around them.'
  return message
}

/** Copies text or offers it for manual copying when the browser denies access. */
export async function copyText(ui, text, announce, message = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text)
    announce(message)
  } catch {
    ui.manual.value = text
    ui.dialog.showModal()
    ui.manual.select()
  }
}
