/**
 * Userscript+ Next — shared contract.
 *
 * FROZEN: every package and app builds against these types. Workers must not
 * edit this file; ask the coordinator for a change instead.
 */
import type { ReadonlySignal } from '@preact/signals-core'

// ---------------------------------------------------------------------------
// Locales
// ---------------------------------------------------------------------------

export const SUPPORTED_LOCALES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ru', 'fr', 'tr', 'it'] as const
export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]

// ---------------------------------------------------------------------------
// Script model (normalized across sources)
// ---------------------------------------------------------------------------

export interface ScriptAuthor {
  name: string
  url: string
}

export interface UserScript {
  /** Id of the ScriptSource that returned it. Global key: `${sourceId}:${id}`. */
  sourceId: string
  /** Source-local id, as a string. */
  id: string
  name: string
  description: string
  version: string
  authors: ScriptAuthor[]
  /** Script page on the source site. */
  url: string
  /** Direct `.user.js` / `.user.css` URL; opening it hands off to the script manager. */
  installUrl: string
  supportUrl?: string
  /** BCP 47-ish locale the source reports for the script, e.g. "en", "zh-CN". */
  locale?: string
  license?: string
  codeSize?: number
  totalInstalls: number
  dailyInstalls: number
  fanScore?: number
  ratings: { good: number; ok: number; bad: number }
  /** ISO 8601 */
  createdAt: string
  /** ISO 8601, last code update */
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Platform primitives (implemented once per app)
// ---------------------------------------------------------------------------

export interface HttpRequestInit {
  signal?: AbortSignal
  headers?: Record<string, string>
}

export interface HttpClient {
  /** GET a URL and parse JSON. Rejects with HttpError on non-2xx or invalid JSON. */
  getJson<T = unknown>(url: string, init?: HttpRequestInit): Promise<T>
}

export class HttpError extends Error {
  override readonly name = 'HttpError'
  constructor(
    message: string,
    readonly url: string,
    /** HTTP status, or 0 for network / parse failures. */
    readonly status: number,
  ) {
    super(message)
  }
}

/** Async JSON-serializable key-value storage (GM_*Value or browser.storage.local). */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
}

export interface PlatformAdapter {
  kind: 'userscript' | 'extension'
  http: HttpClient
  storage: KeyValueStore
  /** Open a URL in a new tab. Opening an installUrl triggers the script manager. */
  openUrl(url: string, opts?: { active?: boolean }): void
  /** Browser UI language, e.g. navigator.language. */
  uiLanguage(): string
}

// ---------------------------------------------------------------------------
// Script sources (plugins)
// ---------------------------------------------------------------------------

export interface SourceContext {
  http: HttpClient
  /** Namespaced storage a source may use for its own caches (e.g. site counts). */
  cache: KeyValueStore
  locale: LocaleCode
  signal?: AbortSignal
}

export interface SourcePage {
  items: UserScript[]
  /** 1-based page number that was requested. */
  page: number
  hasMore: boolean
}

export interface ScriptSource {
  /** Stable id, lowercase, e.g. "greasyfork". */
  id: string
  /** Display name, e.g. "Greasy Fork". */
  name: string
  homepage: string
  /** Adult-content source: hidden unless the user enables it. */
  nsfw: boolean
  defaultEnabled: boolean
  /** Hostnames the source requests (userscript @connect, extension host_permissions). */
  connectHosts: string[]
  /** One page of scripts for a registrable domain ("github.com"). Pages are 1-based. */
  list(domain: string, page: number, ctx: SourceContext): Promise<SourcePage>
  /** Total script count for the domain, or null when unknown. */
  count?(domain: string, ctx: SourceContext): Promise<number | null>
  /** Link to browse all scripts for the domain on the source site. */
  browseUrl(domain: string, locale: LocaleCode): string
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type SortKey = 'relevance' | 'daily' | 'total' | 'rating' | 'updated' | 'created' | 'name'
export type SortDir = 'asc' | 'desc'
export type ThemeSetting = 'system' | 'light' | 'dark'
export type NotifyMode = 'toast' | 'badge' | 'silent'
export type BadgeCorner = 'br' | 'bl' | 'tr' | 'tl'

export interface SortSetting {
  key: SortKey
  dir: SortDir
}

export interface FilterSetting {
  /** Script locales to keep; empty = all. Matching is by primary subtag ("zh" matches "zh-CN"). */
  locales: string[]
  minTotalInstalls: number
  /** Keep scripts updated within N days; null = no limit. */
  updatedWithinDays: number | null
}

export interface Settings {
  /** Missing keys fall back to each source's defaultEnabled. */
  enabledSources: Record<string, boolean>
  sort: SortSetting
  filters: FilterSetting
  theme: ThemeSetting
  language: 'auto' | LocaleCode
  notify: { mode: NotifyMode; toastSeconds: number }
  badge: { corner: BadgeCorner; offsetY: number }
  /** Registrable domains where Userscript+ stays hidden. */
  disabledHosts: string[]
}

export const DEFAULT_SETTINGS: Settings = {
  enabledSources: {},
  sort: { key: 'daily', dir: 'desc' },
  filters: { locales: [], minTotalInstalls: 0, updatedWithinDays: null },
  theme: 'system',
  language: 'auto',
  notify: { mode: 'toast', toastSeconds: 6 },
  badge: { corner: 'br', offsetY: 24 },
  disabledHosts: [],
}

export interface SettingsStore {
  /** Current settings; always a complete Settings (defaults merged in). */
  readonly value: ReadonlySignal<Settings>
  /** Resolves once persisted settings have been loaded. */
  readonly ready: Promise<void>
  /** Shallow-merge top-level keys and persist. Nested objects must be passed whole. */
  update(patch: Partial<Settings>): Promise<void>
  /** Restore DEFAULT_SETTINGS and persist. */
  reset(): Promise<void>
}

// ---------------------------------------------------------------------------
// Catalog (scripts for the current domain across enabled sources)
// ---------------------------------------------------------------------------

export type CatalogStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface SourceProgress {
  sourceId: string
  loadedPages: number
  hasMore: boolean
  /** Total reported by the source's count(), if known. */
  total: number | null
  error: string | null
}

export interface CatalogState {
  status: CatalogStatus
  /** All loaded scripts, de-duplicated by `${sourceId}:${id}`, in source order. */
  items: UserScript[]
  /** Sum of known totals across enabled sources; null until known. */
  total: number | null
  /**
   * false while `total` is a lower bound: some source has more pages and its exact count has not
   * arrived yet (the UI shows e.g. "100+"). true or absent once every enabled source's total is
   * exact. The catalog updates `total` and this flag when the count arrives after `init()` resolved.
   */
  totalExact?: boolean
  hasMore: boolean
  loadingMore: boolean
  /** Set when every enabled source failed. Per-source errors live in `sources`. */
  error: string | null
  sources: SourceProgress[]
}

export interface Catalog {
  readonly state: ReadonlySignal<CatalogState>
  /**
   * Load page 1 of every enabled source (cache first). Resolves as soon as page 1 of every source has
   * settled; exact totals that need a separate count request may arrive later (see `totalExact`).
   * Idempotent.
   */
  init(): Promise<void>
  /** Load the next page of every source that has more. No-op while loading. */
  loadMore(): Promise<void>
  /** Keep loading until no source has more. */
  loadAll(): Promise<void>
  /** Drop caches for this domain and load again from the network. */
  reload(): Promise<void>
}

// ---------------------------------------------------------------------------
// Query (search + filter + sort), i18n, and the services the UI consumes
// ---------------------------------------------------------------------------

export interface QueryInput {
  search: string
  sort: SortSetting
  filters: FilterSetting
}

export type MessageParams = Record<string, string | number>

/**
 * Reactive translator. Reading it inside a Preact component re-renders on
 * language change (it reads a signal internally).
 * - `{name}` placeholders are replaced from params.
 * - When params.count is a number and `${key}_one` / `${key}_other` (any
 *   Intl.PluralRules category) exist, the plural form is chosen.
 * - Missing keys fall back to English, then to the key itself.
 */
export interface Translator {
  t(key: string, params?: MessageParams): string
  readonly locale: ReadonlySignal<LocaleCode>
  formatNumber(n: number, opts?: { compact?: boolean }): string
  /** "3 days ago" style, relative to now. */
  formatRelative(iso: string): string
  formatDate(iso: string): string
}

export interface AppServices {
  /** location.hostname of the page (or active tab, in the extension popup). */
  host: string
  /** Registrable domain derived from host, e.g. "gist.github.com" -> "github.com". */
  domain: string
  platform: PlatformAdapter['kind']
  settings: SettingsStore
  catalog: Catalog
  query(items: UserScript[], input: QueryInput): UserScript[]
  i18n: Translator
  sources: readonly ScriptSource[]
  install(script: UserScript): void
  openUrl(url: string): void
}

export interface CreateAppServicesOptions {
  adapter: PlatformAdapter
  sources: readonly ScriptSource[]
  hostname: string
}
