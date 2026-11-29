import { parse } from 'tldts'

/**
 * Resolve a hostname to its registrable domain ("gist.github.com" -> "github.com").
 * Returns null for IPs, localhost, hostnames without an ICANN public suffix, or empty input.
 */
export function resolveDomain(hostname: string): string | null {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '')
  if (!normalized) return null

  const parsed = parse(normalized, { allowPrivateDomains: false })
  if (parsed.isIp || !parsed.domain || !parsed.isIcann) return null

  return parsed.domain
}
