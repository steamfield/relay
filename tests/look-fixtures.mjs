/** The checks that every type of diagram passes when a page picks another look. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderSvg } from '@steamfield/relay/render'

/** Relay's own look, spelled out. */
export const look = { print: 'offset', corners: 'small', line: 'regular', links: 'regular', paper: 'plain', font: 'system' }
export const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
export const fence = (body) => '```mermaid\n' + body + '\n```\n'

/** Prepares every view of a document. */
export async function scenesOf(markdown) {
  const made = await prepareDocument(markdown, { plain: true, instanceId: 'look' })
  assert.ok(made.ok, made.diagnostics?.[0].message)
  return made.value.roots.flatMap(({ views }) => views.map(({ scene }) => scene))
}

/** Draws a view, in Relay's own look or with other choices. */
export function drawn(scene, layout, chosen) {
  const svg = renderSvg(chosen ? { ...scene, look: { ...look, ...chosen } } : scene, { layout })
  assert.ok(svg.ok, svg.diagnostics?.[0].message)
  return svg.value
}
const numbersIn = (text) => [...text.matchAll(/-?[\d.]+/g)].map(([n]) => Number(n))
/** Where each word, part, group, table, bar and plate is. A part's own place is on its `g`. */
const placesOf = (svg) => [...svg.matchAll(/<text ([^>]*)>(.*?)<\/text>|<g data-(?:node|group)="[^>]*>|<rect [^>]*>/g)]
  .map(([tag, attributes, words]) => words === undefined
    ? tag.match(/ (?:data-node|data-group|transform|x|y|width|height)="[^"]*"/g)
    : [...attributes.match(/ [xy]="[^"]*"/g), words])
/** The corners each link turns at, and its two ends. A turn has its corner as the control point of the curve. */
export const routesOf = (svg) => [...svg.matchAll(/<g data-route="([^"]*)"[^>]*><path d="([^"]*)"/g)].map(([, key, d]) => {
  const points = [...d.matchAll(/([MLQ])([^MLQ]*)/g)].map(([, command, at]) => ({ command, at: numbersIn(at).slice(0, 2) }))
  return { key, corners: points.filter(({ command }) => command === 'Q').map(({ at }) => at), ends: [points[0].at, points.at(-1).at] }
})
/** A link keeps its corners. Its ends move along it, because a larger head needs more room, but never past 20 px. */
export function sameRoutes(drawn, first, where = '') {
  assert.deepEqual(drawn.map(({ key, corners }) => [key, corners]), first.map(({ key, corners }) => [key, corners]),
    where ? `A route changed its corners. ${where}` : undefined)
  for (const [i, { key, ends }] of drawn.entries()) for (const [j, [x, y]] of ends.entries()) {
    const [wasX, wasY] = first[i].ends[j]
    assert.ok(Math.min(Math.abs(x - wasX), Math.abs(y - wasY)) < 0.01, `${key} leaves its line. ${where}`)
    assert.ok(Math.hypot(x - wasX, y - wasY) <= 20, `${key} ends somewhere else. ${where}`)
  }
}
/** Nothing in a drawing is anywhere else than before. */
export function samePlaces(after, before) {
  assert.deepEqual(placesOf(after), placesOf(before))
  sameRoutes(routesOf(after), routesOf(before))
  assert.equal(/viewBox="[^"]*"/.exec(after)[0], /viewBox="[^"]*"/.exec(before)[0])
}
/** Every value of a number attribute, in the order it's written. */
export const all = (svg, attribute) => [...svg.matchAll(new RegExp(` ${attribute}="([\\d.]+)"`, 'g'))].map(([, n]) => Number(n))

/**
 * Compares sizes that were worked out, one or a list. 0.01 px is far less than anyone can see, and more than
 * arithmetic can be off by. Colors, and weights that come straight from a look, can be compared as they are.
 */
export function near(actual, expected, message = '') {
  const [sizes, wanted] = [actual, expected].map((size) => [size].flat().map(Number))
  const isNear = sizes.length === wanted.length && sizes.every((size, i) => Math.abs(size - wanted[i]) <= 0.01)
  assert.ok(isNear, `${sizes.join(', ')} isn’t near ${wanted.join(', ')}. ${message}`)
}

/** Every choice changes the drawing where it should, and moves nothing. */
export async function follows(name, markdown) {
  const views = await scenesOf(markdown)
  assert.ok(views.length, name)
  for (const layout of ['wide', 'compact']) {
    test(`${name}: every choice leaves everything where it is, ${layout}`, () => {
      for (const scene of views) {
        const before = drawn(scene, layout)
        assert.equal(drawn(scene, layout, {}), before, 'spelling Relay’s look out changes nothing')
        for (const chosen of [{ corners: 'square' }, { line: 'heavy' }, { links: 'track' }]) {
          const after = drawn(scene, layout, chosen)
          samePlaces(after, before)
        }
      }
    })

    test(`${name}: outlines and corners follow the look, ${layout}`, () => {
      for (const scene of views) {
        const square = drawn(scene, layout, { corners: 'square' })
        // 14 and more is a rounded part, a pill or a circle, which mean something. 2 and less is inside another outline.
        assert.deepEqual(all(square, 'rx').filter((radius) => radius > 2 && radius < 9), [])
        const heavy = drawn(scene, layout, { line: 'heavy' })
        // A plain shape is one element. A colored one is a group that ends with its outline.
        const outlined = /data-stroke="(?:stroke|plateStroke|muted)"/
        const shells = [
          ...heavy.matchAll(/<(?:rect|path|circle|polygon)[^>]*class="face"[^>]*>/g),
          ...[...heavy.matchAll(/<g class="shell"[^>]*>.*?(<\w+ fill="none"[^>]*>)<\/g>/g)].map(([, outline]) => [outline]),
        ].filter(([shell]) => outlined.test(shell))
        // A chart and a plan have no outline on their faces. pictures-print and look-rows-regressions check their weights.
        assert.equal(shells.length > 0, !['picture', 'gantt'].includes(scene.type), 'outlines to check')
        for (const [shell] of shells) for (const weight of all(shell, 'stroke-width')) assert.ok(weight >= 2.5, shell)
      }
    })
  }
}
