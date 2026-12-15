/** Small machine-readable distributions with the execution environment. */
import { cpus, loadavg, arch, release, platform } from 'node:os'
import { writeFileSync } from 'node:fs'
import { gzipSync, brotliCompressSync } from 'node:zlib'

/** Keep measures in milliseconds rounded only at reporting time. */
export const round = (value) => +value.toFixed(3)

/** Nearest-rank percentiles. */
export function distribution(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const percentile = (q) => round(sorted[Math.ceil(q * sorted.length) - 1])
  return sorted.length
    ? { n: sorted.length, p50: percentile(0.5), p95: percentile(0.95), max: round(sorted.at(-1)) }
    : { n: 0 }
}

/** Compressed byte counts for a complete UTF-8 asset or JSON document. */
export function sizes(input) {
  const bytes = typeof input === 'string' || Buffer.isBuffer(input) ? input : JSON.stringify(input)
  return {
    raw: Buffer.byteLength(bytes),
    gzip: gzipSync(bytes, { level: 9 }).length,
    brotli: brotliCompressSync(bytes).length,
  }
}

/** Record machine and load at capture time without storing browser profiles. */
export function write(name, results) {
  const machine = {
    node: process.version,
    platform: platform(),
    release: release(),
    arch: arch(),
    cpu: cpus()[0].model,
    cores: cpus().length,
    loadavg: loadavg(),
  }
  writeFileSync(
    new URL('../../../evidence/009/perf/' + name + '.json', import.meta.url),
    JSON.stringify({ machine, ...results }, null, 2) + '\n',
  )
}
