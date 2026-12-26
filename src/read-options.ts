/** Reads the options a host passes to a public function. */
import { failure, success, type Result } from './contract.js'

/** Copy only own data properties. Never run user accessors or emit a second read of an option. */
export function readOptions<T extends object>(input: T, keys: (keyof T)[]): Result<T> {
  const invalid = () =>
    failure('E_INPUT', 'Invalid render options.', 'Use a plain object with ' + keys.join(', ') + '.')
  try {
    if (
      !input ||
      typeof input !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))
    )
      return invalid()
    const result = Object.create(null)
    for (const key of Reflect.ownKeys(input)) {
      if (!keys.includes(key as keyof T)) return invalid()
      const entry = Object.getOwnPropertyDescriptor(input, key)
      if (!entry || !('value' in entry)) return invalid()
      result[key] = entry.value
    }
    return success(result as T)
  } catch (cause) {
    return failure('E_INPUT', 'Could not read the render options.', 'Pass plain data.', { cause })
  }
}
