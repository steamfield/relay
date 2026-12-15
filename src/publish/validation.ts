import { success, type Result } from '../contract.js'
import { analyze, options, report, type ValidationOptions, type ValidationReport } from './checks.js'
export type { Finding, ValidationOptions, ValidationReport } from './checks.js'

/** Validate selected blocks without importing layout or touching the DOM. */
export function validateDocument(markdown: unknown, input: ValidationOptions = {}): Result<ValidationReport> {
  const checked = options(input)
  if (!checked.ok) return checked
  const doc = analyze(markdown, checked.value)
  return doc.ok ? success(report(doc.value, checked.value.instanceId ?? doc.value.revision)) : doc
}
