import { unified } from 'unified';
import remarkParse from 'remark-parse';
import MarkdownIt from 'markdown-it';

const md = new MarkdownIt();
export function fences(source, host) {
  const lines = [...source.matchAll(/[^\n]*(?:\n|$)/g)].filter(m => m[0].length).map(m => ({start:m.index, text:m[0].replace(/\r?\n$/, '')}));
  let raw = [];
  if (host === 'remark') {
    const visit = node => { if (node.type === 'code' && node.position && /^(?:`{3,}|~{3,})/.test(source.slice(node.position.start.offset))) raw.push({start:node.position.start.line-1,end:node.position.end.line,info:node.lang || '',body:node.value,offset:node.position.start.offset}); for (const child of node.children || []) visit(child); };
    visit(unified().use(remarkParse).parse(source));
  } else {
    raw = md.parse(source, {}).filter(t => t.type === 'fence').map(t => ({start:t.map[0],end:t.map[1],info:t.info.trim().split(/\s+/)[0],body:t.content.replace(/\n$/, ''),offset:null}));
  }
  return raw.map(b => {
    const open = lines[b.start]?.text || ''; const match = open.match(/(`{3,}|~{3,})/); const marker = match?.[0] || '';
    const last = lines[b.end-1]?.text || ''; const closed = b.end-1 > b.start && new RegExp('^\\s*(?:>\\s*)*(?:[-+*]\\s+)?'+marker[0]+'{'+marker.length+',}\\s*$').test(last);
    const bodyLines = b.body.split('\n'); let cursor = b.start+1; let map = []; let valid = true;
    for (let i=0;i<bodyLines.length;i++) {
      const value = bodyLines[i]; const line = lines[cursor++];
      if (!line) { if (value !== '') valid=false; break; }
      const at = value ? line.text.indexOf(value) : line.text.length;
      if (at < 0) { valid=false; break; }
      for (let j=0;j<value.length;j++) map.push(line.start+at+j);
      if (i<bodyLines.length-1) map.push(line.start+line.text.length);
    }
    if (typeof process !== 'undefined' && process.env.NEGATIVE_CONTROL === '1' && map.length) map = map.map(offset => offset + 1);
    return {...b, marker,closed,map:valid?map:null};
  });
}
export function select(b, mode) {
  if (b.info !== 'mermaid') return 'pass';
  const lines=b.body.split('\n'); const marker=lines.findIndex(s=>/^\s*%%@relay(?:\s|$)/.test(s));
  const command=lines.findIndex(s=>/^\s*%%@(view|step|send|then|state|kind|poster|owner|summary|rows|subtitle)(?:\s|$)/.test(s));
  if (marker < 0 && command >= 0) return 'failure:missing-marker';
  if (marker >= 0) { if (!/^\s*%%@relay\s+1\s*$/.test(lines[marker])) return 'failure:version'; if (!b.closed) return 'failure:unclosed'; return 'claim'; }
  if (mode === 'plain' && /^\s*(flowchart|graph)\s+(LR|RL|TB|TD|BT)\b/m.test(b.body)) { if (!b.closed) return 'failure:unclosed'; if (/^\s*classDef\b/m.test(b.body)) return 'warning:unsupported'; return 'claim'; }
  return 'pass';
}
export function position(source, offset) { const prior=source.slice(0,offset); const line=prior.split('\n'); return {line:line.length,column:line.at(-1).length+1,editor:{line:line.length-1,character:line.at(-1).length}}; }
