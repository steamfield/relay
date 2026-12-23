/** Exercises the tools for large systems over an unsaved editor buffer. */
import assert from 'node:assert/strict'

/**
 * Opens every view on one page, then renames a part and back beside the built-in Markdown support.
 * @throws {Error} When the page misses a view, or a rename changes anything but the part's ID.
 */
export async function author({ request, side }, report) {
  await request('shop.md')
  await request('relay.showAllViews')
  const frame = await side('h1:has-text("4 diagrams")')
  const names = await frame.locator('h2, h3').allInnerTexts()
  assert.deepEqual(names, ['Shop', 'Payments', 'Retries', 'Orders'])
  const drawn = await frame.locator('img').evaluateAll((images) => images.map((image) => image.naturalWidth > 0))
  assert.deepEqual(drawn, [true, true, true, true])
  report('all views', await frame.locator('h1').innerText())

  const renamed = await request('rename orders to purchases')
  assert.equal(renamed.placeholder, 'orders')
  assert.equal(renamed.after, renamed.before.replace(/(?<!Open )\borders\b/g, 'purchases'))
  const back = await request('rename purchases to orders')
  assert.equal(back.after, renamed.before)
  report('rename', 'orders to purchases and back')
}
