import {fences} from './adapter.mjs';
window.measure = source => Object.fromEntries(['remark','markdown-it'].map(host=>{const start=performance.now(); const count=fences(source,host).length;return [host,{count,parseMs:performance.now()-start}];}));
