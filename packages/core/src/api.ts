/**
 * Public API of @usp/core. The signatures below are part of the frozen
 * contract; the `core` worker replaces the stub bodies (it may move the
 * implementations into other modules and re-export them from here).
 */
import type { ReadonlySignal } from '@preact/signals-core'
import type {
  AppServices,
  Catalog,
  CreateAppServicesOptions,
  KeyValueStore,
  LocaleCode,
  PlatformAdapter,
  QueryInput,
  ScriptSource,
  Settings,
  SettingsStore,
  Translator,
  UserScript,
} from './types'

const todo = (name: string): never => {
  throw new Error(`@usp/core: ${name} is not implemented yet`)
}

/** Registrable domain for a hostname ("gist.github.com" -> "github.com"); null for IPs, localhost, or unknown suffixes. */
export function resolveDomain(hostname: string): string | null {
  return todo(`resolveDomain(${hostname})`)
}

/** Pick the UI locale from the user's preference and the browser language. */
export function resolveLocale(preference: 'auto' | LocaleCode, uiLanguage: string): LocaleCode {
  return todo(`resolveLocale(${preference}, ${uiLanguage})`)
}

/** In-memory KeyValueStore (tests, dev playground). Values are structured-cloned. */
export function memoryStore(initial?: Record<string, unknown>): KeyValueStore {
  return todo(`memoryStore(${Object.keys(initial ?? {}).length})`)
}

/** Prefix every key, so sources and caches never collide. */
export function namespacedStore(store: KeyValueStore, prefix: string): KeyValueStore {
  return todo(`namespacedStore(${typeof store}, ${prefix})`)
}

/** Settings persisted under the key "settings" of the given store. */
export function createSettingsStore(storage: KeyValueStore): SettingsStore {
  return todo(`createSettingsStore(${typeof storage})`)
}

export function isSourceEnabled(settings: Settings, source: ScriptSource): boolean {
  return todo(`isSourceEnabled(${typeof settings}, ${source.id})`)
}

export function isDomainDisabled(settings: Settings, domain: string): boolean {
  return todo(`isDomainDisabled(${typeof settings}, ${domain})`)
}

export interface CreateCatalogOptions {
  domain: string
  sources: readonly ScriptSource[]
  settings: SettingsStore
  adapter: PlatformAdapter
  locale: ReadonlySignal<LocaleCode>
  /** Page-cache lifetime; default 6 hours. */
  cacheTtlMs?: number
}

/** Loads scripts for one domain across the enabled sources, with a storage-backed page cache. */
export function createCatalog(options: CreateCatalogOptions): Catalog {
  return todo(`createCatalog(${options.domain})`)
}

/** Pure search + filter + sort. "relevance" keeps source order unless a search is active. */
export function queryScripts(items: readonly UserScript[], input: QueryInput): UserScript[] {
  return todo(`queryScripts(${items.length}, ${input.search})`)
}

export function createTranslator(
  language: ReadonlySignal<'auto' | LocaleCode>,
  uiLanguage: string,
): Translator {
  return todo(`createTranslator(${language.value}, ${uiLanguage})`)
}

/** Wire everything for one page/tab. Resolves to null when the hostname has no registrable domain. */
export async function createAppServices(options: CreateAppServicesOptions): Promise<AppServices | null> {
  return todo(`createAppServices(${options.hostname})`)
}
