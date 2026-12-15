/**
 * Phase 2 private JSON contract. Extend proof/poc/contract.mjs.
 * source/document.mjs compileDocument(markdown,{mode='plain',host='markdown-it',strict=false}={})
 * -> {roots:[{id,path,views:View[]}], diagnostics:[{code,message,repair,line,column,...}]}.
 * id is revision+root scoped. path is root path string. Failed children absent, parent
 * and healthy siblings remain. Strict failure throws SourceError. Views in source order.
 * View adds path (dot string), range (original Markdown), direction, groups:[{id,label,nodes:string[],inside}],
 * Node adds shape (scanner), owners:string[] (potential owner ids), kind service if unspecified.
 * Edge adds style (scanner). Owner write value is id or null, independent of state.
 * Each story checkpoint includes all nodes with state, detail, owner. See experiments/004/sample.mjs.
 * geometry/layout.mjs async layout(view,width) returns prior geometry plus groups:[{id,x,y,w,h}],
 * boxes with ownerY (relative baseline for ownership line if owners), routes as before.
 * Draw group label at x+12,y+19, size 13 bold. Draw non-service glyph in prior title slot.
 * All text at 1:1. Width may exceed slot for dense static root only. No fixture keys.
 */
export { SourceError } from '../poc/contract.mjs'
