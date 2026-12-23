/** The page around a mock drawing: Relay's shipped player and explorer styles, with the script's markup written out. */
import { readFile } from 'node:fs/promises'
import { marks } from '../../../dist/render/glyphs.js'

const root = new URL('../../../', import.meta.url)
const css = (await Promise.all(['dist/render/figure.css', 'dist/player/interactive.css'].map((f) => readFile(new URL(f, root), 'utf8')))).join('\n')

const own = `
body { margin: 0; background: #fff; font: 400 15px/1.5 system-ui, sans-serif; color: #121816 }
.board { display: flex; gap: 72px; align-items: flex-start; padding: 32px; width: max-content }
.screen { box-sizing: border-box }
.screen > p { margin: 0 0 14px; font-size: 13px; color: #52605b }
.wide { width: 1120px } .long { width: 1040px } .middle { width: 720px } .colors { width: 1088px } .board:has(.colors) { flex-direction: column; gap: 40px } .board:has(.phone) { flex-direction: row; gap: 72px } .board:has(.colors):has(.phone) { display: grid; grid-template-columns: auto auto; gap: 24px 72px } .board:has(.colors) .phone { grid-row: span 2 } .phone { width: 328px }
.board:has(.level) { display: grid; grid-template-columns: auto auto; gap: 48px 72px } .level { width: 1088px }
.dark { background: #141b19; color: #edf3f0 } .dark .screen > p { color: #bac9c2 }
.sideways { overflow: hidden; width: 328px }
.relay-map .sideways svg { margin: 0; max-width: none }
.screen h2.title { margin: 0 0 14px; font-size: 18px; line-height: 24px }
.relay-figure { margin: 0 !important }
.relay-names { position: sticky; top: 0; display: grid; gap: 4px; background: var(--paper); z-index: 2; margin-top: 10px }
.relay-name { border: 1.25px solid var(--edge); border-radius: 4px; padding: 7px 6px 8px; font-size: 14px; line-height: 18px; font-weight: 650; background: var(--paper) }
.relay-name[data-outside] { border-style: dashed; color: var(--muted); border-color: var(--muted); background: #f8faf9 }
.dark .relay-name[data-outside] { background: #202e29 }
.relay-name[data-state=waiting] { background: #f4b740; border-color: #121816; color: #121816 }
.relay-name span { display: flex; gap: 5px; align-items: center; font-size: 13px; margin-top: 1px }
.relay-map .relay-name svg { margin: 0 }
.relay-name small { display: block; font-size: 12px; font-weight: 400; line-height: 16px }
.relay-map .relay-names + svg { margin: 0 }
`

const back = 'M15 5 8 12 15 19', forward = 'M9 5 16 12 9 19'
const chevron = (d, off) => `<button type="button" ${off ? 'aria-disabled="true"' : ''}><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`

export function controls({ position, time, caption, messages, steps, ended }) {
  const list = messages
    .map(([line, status]) => `<button type="button"><span>${line}</span><span>${status}</span></button>`)
    .join('')
  const hops = steps
    .map((s) => {
      const moving = s.progress > 0 && s.progress < 1
      return `<div class="relay-hop"><span class="relay-link" style="--progress:${s.progress}" ${moving ? 'data-moving' : ''}></span><button type="button" class="relay-stop" ${s.progress === 1 ? 'data-reached' : ''} ${s.current ? 'aria-current="step"' : ''}>${s.name}</button></div>`
    })
    .join('')
  return `<div class="relay-controls"><div class="relay-dock"><div class="relay-caption"><div class="relay-status"><span class="relay-position">${position}</span><div class="relay-scrub"><output>${time}</output></div></div><div class="relay-headings"><h2>${caption}</h2></div></div>
<div class="relay-transport"><button type="button" class="relay-play"><svg viewBox="0 0 16 16"><path d="${ended ? 'M3 2L14 8L3 14Z' : 'M3 2H7V14H3ZM10 2H14V14H10Z'}"/></svg><span>${ended ? 'Replay' : 'Pause'}</span></button><button type="button" class="relay-restart"><svg viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/></svg></button></div>
<div class="relay-feedback"><div class="relay-deliveries">${list}</div></div></div>
<div class="relay-steps">${chevron(back)}${hops}${chevron(forward, true)}</div></div>`
}

export function names(people) {
  const cells = people
    .map((n) => `<div class="relay-name" ${n.outside ? 'data-outside' : ''} ${n.state ? `data-state="${n.state}"` : ''}>${n.label}${n.state ? `<span><svg width="12" height="12"><path d="${marks[n.state]}" fill="currentColor"/></svg>${n.state[0].toUpperCase() + n.state.slice(1)}</span><small>${n.detail ?? ''}</small>` : ''}</div>`)
    .join('')
  return `<div class="relay-names" style="grid-template-columns:repeat(${people.length},1fr)">${cells}</div>`
}

/** `beside` puts the controls to the right, which is what the player does when a tall drawing leaves room. */
export function figure({ path, title, map, controls = '', beside, scope, theme = 'light' }) {
  const crumbs = (path ?? []).map((name, i) => (i === path.length - 1 ? `<strong>${name}</strong>` : `<button type="button">${name}</button><span>›</span>`)).join('')
  return `<section data-relay-root data-relay-active>${path ? `<nav class="relay-path"><button type="button">← Back</button><div class="relay-crumbs">${crumbs}</div><button type="button" class="relay-views">Views</button></nav>` : ''}${title ? `<h2 class="title">${title}</h2>` : ''}
<figure class="relay-figure" data-theme="${theme}"><div class="relay-stage ${beside ? 'relay-beside' : ''}" style="--relay-drawing-width:${beside}px"><div class="relay-map">${map}</div>${scope ? `<button type="button" class="relay-scope">${scope}</button>` : ''}${controls}</div>
<details class="relay-walkthrough"><summary>Read the walkthrough</summary></details></figure></section>`
}

export function board(title, screens, theme = 'light') {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><style>${css}\n${own}</style><body class="${theme}"><main class="board">${screens
    .map((s) => `<section class="screen ${s.size}"><p>${s.note}</p>${s.html}</section>`)
    .join('')}</main></body></html>\n`
}
