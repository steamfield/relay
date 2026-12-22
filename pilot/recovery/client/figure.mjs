/** Starts the figure's own player on a page that already shows its still. */
import { mount } from 'relay-diagrams/player'

const mounted = mount(document.querySelector('#figure > figure'))
if (!mounted.ok) throw new Error(mounted.diagnostics[0].message)
