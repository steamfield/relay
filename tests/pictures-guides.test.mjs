import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document } from './fixtures.mjs'

const names = [/\bpies?\b/i, /\bxy(?:charts?)?\b/i, /\bmind ?maps?\b/i, /\btimelines?\b/i, /\bgit ?graphs?\b/i]
const pages = ['README', 'Product', 'docs/author-guide', 'docs/large-systems', 'docs/install', 'AGENTS']

for (const page of pages)
  test(page + ' includes all five pictures among the diagrams Relay draws today', () => {
    const prose = document(page)
      .replace(/^```[^\n]*\n[\s\S]*?^```$/gm, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*`]/g, '')
      .replace(/\s+/g, ' ')
    const missing = names.filter((name) => !name.test(prose))
    const outdated = prose.split(/[.!?|]/).filter((sentence) => {
      if (/\b(?:six|6) (?:diagram )?(?:types|kinds)\b/i.test(sentence)) return true
      if (!names.some((name) => name.test(sentence)) && !/charts (?:that )?Mermaid draws/i.test(sentence)) return false
      return /\bstill to come\b|\bnot yet (?:drawn|supported)\b|\bdoes(?:n['’]t| not) (?:draw|support)\b/i.test(sentence)
    })
    assert.deepEqual({ missing, outdated }, { missing: [], outdated: [] })
  })
