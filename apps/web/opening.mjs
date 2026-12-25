/** The mark that stands in for the first drawing while Relay's code arrives. The page is published with it. */

const words = { playground: 'Drawing the diagram', read: 'Opening the document' }

/**
 * @param {HTMLElement} element The mark, with room for its words.
 * @param {HTMLElement} text What a screen reader is told.
 * @returns `show` moves it to a page's place, and `finish` takes it away for good.
 */
export function mountOpening(element, text) {
  return {
    show(page) {
      if (element.dataset.done !== undefined) return
      element.dataset.page = page
      text.textContent = words[page]
    },
    finish() {
      element.dataset.done = ''
    },
  }
}
