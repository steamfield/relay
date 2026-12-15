/** Read real, editable examples from the research corpus at startup. */
import {readFileSync} from 'node:fs'
const read = name => readFileSync(new URL('../../'+name, import.meta.url),'utf8')
const blocks = name => read(name).match(/^```mermaid\n[\s\S]*?^```$/gm)

/** Each menu entry contains Markdown alone. */
export const examples = {
  foreman: blocks('Scenarios.md')[1],
  plain: '```mermaid\n'+read('experiments/008/foreman.mmd').trimEnd()+'\n```',
  shop: blocks('Examples/shop.md').slice(0,2).join('\n\n')
}
