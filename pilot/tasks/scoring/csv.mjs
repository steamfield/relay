/** Reads the results sheet as saved by a spreadsheet: comma separated, with one row per line. */

/** Splits one line into cells, honoring quoted cells and doubled quotes. */
function splitCells(line, number) {
  const cells = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const character = line[i]
    if (character === '"' && quoted && line[i + 1] === '"') {
      cell += '"'
      i++
    } else if (character === '"') quoted = !quoted
    else if (character === ',' && !quoted) {
      cells.push(cell.trim())
      cell = ''
    } else cell += character
  }
  if (quoted) throw new Error(`Row ${number}: a quote is never closed. Keep each note on one line and close its quotes.`)
  return [...cells, cell.trim()]
}

/**
 * Turns the sheet into one object per filled row, keyed by column name.
 * `row` is the line number in the file, which is also the row number a spreadsheet shows.
 *
 * @throws {Error} When the header differs from `columns`, or a row has an open quote or the wrong number of cells.
 */
export function readSheet(text, columns) {
  const [header, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (splitCells(header, 1).join() !== columns.join())
    throw new Error(`Row 1: the header must be ${columns.join(',')}. Copy it from pilot/tasks/results.csv.`)

  const rows = []
  for (const [index, line] of lines.entries()) {
    const number = index + 2
    const cells = splitCells(line, number)
    if (cells.every((cell) => !cell)) continue
    if (cells.length !== columns.length)
      throw new Error(`Row ${number}: found ${cells.length} cells, expected ${columns.length}. Quote any note that contains a comma.`)
    rows.push({ row: number, ...Object.fromEntries(columns.map((name, i) => [name, cells[i]])) })
  }
  return rows
}
