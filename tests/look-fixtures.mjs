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
/** Where each word is, and the paths of the links without their turns. */
const placesOf = (svg) => [...svg.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)]
  .map(([, attributes, words]) => [/ ?x="([^"]*)"/.exec(attributes)?.[1], / y="([^"]*)"/.exec(attributes)?.[1], words])
/** Every value of a number attribute, in the order it's written. */
export const all = (svg, attribute) => [...svg.matchAll(new RegExp(` ${attribute}="([\\d.]+)"`, 'g'))].map(([, n]) => Number(n))

/** Every choice changes the drawing where it should, and moves nothing. */
export async function follows(name, markdown) {
  const views = await scenesOf(markdown)
  assert.ok(views.length, name)
  for (const layout of ['wide', 'compact']) {
    test(`${name}: every choice leaves words and sizes where they are, ${layout}`, () => {
      for (const scene of views) {
        const before = drawn(scene, layout)
        assert.equal(drawn(scene, layout, {}), before, 'spelling Relay’s look out changes nothing')
        for (const chosen of [{ corners: 'square' }, { line: 'heavy' }, { links: 'track' }]) {
          const after = drawn(scene, layout, chosen)
          assert.deepEqual(placesOf(after), placesOf(before))
          assert.equal(/viewBox="[^"]*"/.exec(after)[0], /viewBox="[^"]*"/.exec(before)[0])
        }
      }
    })

    test(`${name}: outlines and corners follow the look, ${layout}`, () => {
      for (const scene of views) {
        const square = drawn(scene, layout, { corners: 'square' })
        // 14 and more is a rounded part, a pill or a circle, which mean something. 2 and less is inside another outline.
        assert.deepEqual(all(square, 'rx').filter((radius) => radius > 2 && radius < 9), [])
        const heavy = drawn(scene, layout, { line: 'heavy' })
        const shells = [...heavy.matchAll(/<(?:rect|path|circle|polygon)[^>]*class="face"[^>]*data-stroke="(?:stroke|plateStroke|muted)"[^>]*>/g)]
        for (const [shell] of shells) for (const weight of all(shell, 'stroke-width')) assert.ok(weight >= 2.5, shell)
      }
    })
  }
}
