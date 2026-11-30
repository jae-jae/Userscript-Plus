import type { LocaleCode, ScriptAuthor, ScriptSource, SourceContext, SourcePage, UserScript } from '@usp/core'
import { HttpError } from '@usp/core'

export interface GreasyforkFamilyConfig {
  id: string
  name: string
  /** Public site, e.g. "https://greasyfork.org" (script pages, browse links). */
  siteBase: string
  /** JSON API, e.g. "https://api.greasyfork.org" (paginated by-site lists). */
  apiBase: string
  /** Domain -> count map, e.g. "https://api.greasyfork.org/scripts/by-site.json" (the api. host; greasyfork.org itself sits behind a Cloudflare challenge). */
  countUrl: string
  nsfw: boolean
  defaultEnabled: boolean
}

interface BySiteCacheEntry {
  at: number
  data: Record<string, unknown>
}

const PAGE_SIZE = 100
const COUNT_CACHE_KEY = 'by-site'
const COUNT_TTL_MS = 24 * 60 * 60 * 1000

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toStringOrDefault(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function toOptionalNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function parseFanScore(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function mapAuthors(users: unknown): ScriptAuthor[] {
  if (!Array.isArray(users)) return []
  const authors: ScriptAuthor[] = []
  for (const entry of users) {
    if (!isRecord(entry)) continue
    authors.push({
      name: toStringOrDefault(entry.name),
      url: toStringOrDefault(entry.url),
    })
  }
  return authors
}

function mapScript(raw: unknown, sourceId: string): UserScript | null {
  if (!isRecord(raw)) return null
  if (raw.deleted === true) return null

  const rawId = raw.id
  const hasValidId =
    (typeof rawId === 'number' && Number.isFinite(rawId)) || (typeof rawId === 'string' && rawId.length > 0)
  if (!hasValidId) return null

  const installUrl = toOptionalNonEmptyString(raw.code_url)
  if (!installUrl) return null

  const createdAt = toStringOrDefault(raw.created_at)
  const updatedAt = toOptionalNonEmptyString(raw.code_updated_at) ?? createdAt

  const script: UserScript = {
    sourceId,
    id: String(rawId),
    name: toStringOrDefault(raw.name),
    description: toStringOrDefault(raw.description),
    version: toStringOrDefault(raw.version),
    authors: mapAuthors(raw.users),
    url: toStringOrDefault(raw.url),
    installUrl,
    codeSize: toFiniteNumber(raw.code_size),
    totalInstalls: toFiniteNumber(raw.total_installs),
    dailyInstalls: toFiniteNumber(raw.daily_installs),
    ratings: {
      good: toFiniteNumber(raw.good_ratings),
      ok: toFiniteNumber(raw.ok_ratings),
      bad: toFiniteNumber(raw.bad_ratings),
    },
    createdAt,
    updatedAt,
  }

  const supportUrl = toOptionalNonEmptyString(raw.support_url)
  if (supportUrl !== undefined) script.supportUrl = supportUrl

  const locale = toOptionalNonEmptyString(raw.locale)
  if (locale !== undefined) script.locale = locale

  const license = toOptionalNonEmptyString(raw.license)
  if (license !== undefined) script.license = license

  const fanScore = parseFanScore(raw.fan_score)
  if (fanScore !== undefined) script.fanScore = fanScore

  return script
}

function extractConnectHosts(urls: string[]): string[] {
  const hosts = new Set<string>()
  for (const raw of urls) {
    if (!raw) continue
    try {
      hosts.add(new URL(raw).hostname)
    } catch {
      // Ignore malformed optional URLs
    }
  }
  return [...hosts]
}

function isValidBySiteCache(value: unknown): value is BySiteCacheEntry {
  return isRecord(value) && typeof value.at === 'number' && Number.isFinite(value.at) && isRecord(value.data)
}

function readDomainCount(data: Record<string, unknown>, domain: string): number | null {
  if (!Object.hasOwn(data, domain)) return null
  const value = data[domain]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Greasy Fork and its sister sites share one API shape. */
export function createGreasyforkFamilySource(config: GreasyforkFamilyConfig): ScriptSource {
  const siteBase = stripTrailingSlash(config.siteBase)
  const apiBase = stripTrailingSlash(config.apiBase)
  const connectHosts = extractConnectHosts([apiBase, siteBase, config.countUrl])

  return {
    id: config.id,
    name: config.name,
    homepage: config.siteBase,
    nsfw: config.nsfw,
    defaultEnabled: config.defaultEnabled,
    connectHosts,

    async list(domain: string, page: number, ctx: SourceContext): Promise<SourcePage> {
      if (!Number.isInteger(page) || page < 1) {
        throw new RangeError(`Invalid page number ${String(page)}: expected an integer >= 1`)
      }

      const query = new URLSearchParams({
        page: String(page),
        filter_locale: '0',
      })
      const url = `${apiBase}/${encodeURIComponent(ctx.locale)}/scripts/by-site/${encodeURIComponent(domain)}.json?${query}`
      const raw = await ctx.http.getJson<unknown>(url, ctx.signal ? { signal: ctx.signal } : undefined)
      if (!Array.isArray(raw)) {
        throw new HttpError(`Expected JSON array from ${config.id}`, url, 0)
      }

      const items: UserScript[] = []
      for (const entry of raw) {
        const mapped = mapScript(entry, config.id)
        if (mapped) items.push(mapped)
      }

      return {
        items,
        page,
        hasMore: raw.length >= PAGE_SIZE,
      }
    },

    async count(domain: string, ctx: SourceContext): Promise<number | null> {
      if (!config.countUrl) return null

      const cachedRaw = await ctx.cache.get<unknown>(COUNT_CACHE_KEY)
      const cached = isValidBySiteCache(cachedRaw) ? cachedRaw : undefined
      const now = Date.now()
      if (cached && now - cached.at >= 0 && now - cached.at < COUNT_TTL_MS) {
        return readDomainCount(cached.data, domain)
      }

      try {
        const fetched = await ctx.http.getJson<unknown>(
          config.countUrl,
          ctx.signal ? { signal: ctx.signal } : undefined,
        )
        if (!isRecord(fetched)) {
          throw new HttpError(`Expected JSON object from ${config.id}`, config.countUrl, 0)
        }
        await ctx.cache.set<BySiteCacheEntry>(COUNT_CACHE_KEY, { at: Date.now(), data: fetched })
        return readDomainCount(fetched, domain)
      } catch (err) {
        if (cached) {
          return readDomainCount(cached.data, domain)
        }
        throw err
      }
    },

    browseUrl(domain: string, locale: LocaleCode): string {
      return `${siteBase}/${encodeURIComponent(locale)}/scripts/by-site/${encodeURIComponent(domain)}`
    },
  }
}
