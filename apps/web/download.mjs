/** Hands the reader a file made on the page. */

/**
 * Asks the browser to save text as a file, and announces that it was asked or that it refused.
 * The browser doesn't say whether the file was saved. The address lives 30 seconds, so a slow save still finds it.
 */
export function download(text, type, filename, announce) {
  const anchor = document.createElement('a')
  try {
    anchor.download = filename
    anchor.href = URL.createObjectURL(new Blob([text], { type }))
    anchor.click()
    announce('Download requested · ' + filename)
  } catch {
    announce('Download failed. Check browser permissions and try the download again.')
  } finally {
    if (anchor.hasAttribute('href')) setTimeout(() => URL.revokeObjectURL(anchor.href), 30000)
  }
}
