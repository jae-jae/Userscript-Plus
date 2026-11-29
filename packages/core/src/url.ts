/**
 * Return true only for strings that parse with `new URL(url)` and whose protocol is `http:` or `https:`.
 */
export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
