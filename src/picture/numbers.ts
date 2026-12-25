/** Formats a series or axis for both the picture and its table. */
export function numbers(values: number[], useGrouping = true) {
  const plain = new Intl.NumberFormat('en-US', { useGrouping, maximumFractionDigits: 20 })
  const texts = values.map(value => {
    if (value === 0) return '0'
    const text = plain.format(value)
    if (Math.abs(value) < 1e-13) return value.toExponential()
    if (text.replaceAll(/[,-]/g, '').length <= 15) return text
    const short = value.toExponential()
    return short.length < text.length ? short : text
  })
  // Align ordinary decimals without giving every whole number a long tail of zeros.
  const digits = Math.max(0, ...texts.map(text => text.split('.')[1]?.length ?? 0))
  if (!digits || digits > 4) return texts
  return texts.map(text => {
    if (text === '0' || text.includes('e')) return text
    const [whole, fraction = ''] = text.split('.')
    return whole + '.' + fraction.padEnd(digits, '0')
  })
}
