/** Picks from the menu of examples in Playground and Read, the way a visitor does. */

const menu = (page) => page.getByRole('menu', { name: 'Examples' })

async function open(page) {
  await page.getByRole('button', { name: 'Examples', exact: true }).click()
  await menu(page).waitFor()
}

/** Opens the example with this key. */
export async function chooseExample(page, key) {
  await open(page)
  await menu(page).locator(`[value="${key}"]`).click()
}

/** The key of every example, in the menu's order. It leaves the menu closed. */
export async function exampleKeys(page) {
  await open(page)
  const keys = await menu(page).getByRole('menuitem').evaluateAll((items) => items.map((item) => item.value))
  await page.keyboard.press('Escape')
  return keys
}
