/**
 * The tests of a theme whose choices a team changed, for one preset. Node runs the tests of a file one after the
 * other and only files side by side, so each preset has a file of its own.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { renderSvg } from '@steamfield/relay'
import { value } from './fixtures.mjs'
import { routesOf, sameRoutes } from './look-fixtures.mjs'
import { drawingsOf } from './theme-checks.mjs'

/** The name of the check whose known problems a mix can list. */
export const contrast = 'every word and line can be read against what is behind it'

function* combinations(from) {
  for (const corners of ['square', 'small', 'soft'])
    for (const line of ['fine', 'regular', 'heavy'])
      for (const links of ['fine', 'regular', 'heavy', 'track'])
        for (const font of ['system', 'bitter', 'rubik']) yield { from, corners, line, links, font }
}

/** Paper, parts and words. A print can add shapes of its own inside a part. */
function places(svg) {
  const words = [...svg.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)]
  return {
    page: svg.match(/viewBox="[^"]*"/)[0],
    parts: [...svg.matchAll(/<g data-(node|group)="([^"]*)"[^>]*>/g)].map(([tag, , id]) =>
      [id, tag.match(/transform="[^"]*"/)?.[0]]),
    words: words.map(([, at, text]) => [at.match(/\b[xy]="[^"]*"/g), text.replace(/<[^>]*>/g, '')]),
  }
}

// Exercise every diagram type in both modes and layouts, including each step of the stories.
const examples = ['parts', 'story', 'sequence', 'order', 'er', 'class', 'gantt',
  'pie', 'gitGraph', 'mindmap.md', 'timeline.md', 'xychart.md']

/** Registers the test that draws every mix of a preset's choices. */
export function checkCombinations(from) {
  test(from + ' keeps every combination in place, small and free of private IDs', async () => {
    for (const { scene, layout, mode, step, own, document } of await drawingsOf('switchboard', examples)) {
      const expected = places(own)
      const routes = routesOf(own)
      const limit = 2 * gzipSync(own).length
      for (const theme of combinations(from)) {
        const svg = value(renderSvg(scene, { layout, mode, step, theme }))
        const where = JSON.stringify({ theme, diagram: document.name, view: scene.path, layout, mode, step })
        assert.deepEqual(places(svg), expected, `The page, parts or words moved. ${where}`)
        sameRoutes(routesOf(svg), routes, where)
        assert.deepEqual(svg.match(/ id="[^"]+"/g), [' id="relay-title"', ' id="relay-desc"'],
          `Unexpected IDs in the SVG. ${where}`)
        assert.doesNotMatch(svg, /url\(|<pattern|<clipPath|NaN|undefined|Infinity/,
          `Invalid value or private reference in the SVG. ${where}`)
        const bytes = gzipSync(svg).length
        assert.ok(bytes <= limit, `Compressed SVG is ${bytes} bytes, limit ${limit}. ${where}`)
      }
    }
  })
}
