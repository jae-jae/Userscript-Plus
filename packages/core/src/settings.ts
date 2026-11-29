import { signal } from '@preact/signals-core'
import {
  type BadgeCorner,
  DEFAULT_SETTINGS,
  type KeyValueStore,
  type LocaleCode,
  type NotifyMode,
  type ScriptSource,
  type Settings,
  type SettingsStore,
  type SortDir,
  type SortKey,
  SUPPORTED_LOCALES,
  type ThemeSetting,
} from './types'

const SORT_KEYS: ReadonlySet<SortKey> = new Set([
  'relevance',
  'daily',
  'total',
  'rating',
  'updated',
  'created',
  'name',
])
const SORT_DIRS: ReadonlySet<SortDir> = new Set(['asc', 'desc'])
const THEMES: ReadonlySet<ThemeSetting> = new Set(['system', 'light', 'dark'])
const NOTIFY_MODES: ReadonlySet<NotifyMode> = new Set(['toast', 'badge', 'silent'])
const BADGE_CORNERS: ReadonlySet<BadgeCorner> = new Set(['br', 'bl', 'tr', 'tl'])
const LOCALES: ReadonlySet<LocaleCode> = new Set(SUPPORTED_LOCALES)

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function pickEnum<T extends string>(value: unknown, allowed: ReadonlySet<T>, fallback: T): T {
  return typeof value === 'string' && allowed.has(value as T) ? (value as T) : fallback
}

function cloneDefaults(): Settings {
  return {
    enabledSources: { ...DEFAULT_SETTINGS.enabledSources },
    sort: { ...DEFAULT_SETTINGS.sort },
    filters: {
      locales: [...DEFAULT_SETTINGS.filters.locales],
      minTotalInstalls: DEFAULT_SETTINGS.filters.minTotalInstalls,
      updatedWithinDays: DEFAULT_SETTINGS.filters.updatedWithinDays,
    },
    theme: DEFAULT_SETTINGS.theme,
    language: DEFAULT_SETTINGS.language,
    notify: { ...DEFAULT_SETTINGS.notify },
    badge: { ...DEFAULT_SETTINGS.badge },
    disabledHosts: [...DEFAULT_SETTINGS.disabledHosts],
  }
}

function sanitizeEnabledSources(raw: unknown): Record<string, boolean> {
  if (!isPlainObject(raw)) return { ...DEFAULT_SETTINGS.enabledSources }
  const out: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'boolean') {
      out[key] = value
    }
  }
  return out
}

function sanitizeSettings(raw: unknown): Settings {
  if (!isPlainObject(raw)) return cloneDefaults()

  const rawSort = isPlainObject(raw.sort) ? raw.sort : undefined
  const rawFilters = isPlainObject(raw.filters) ? raw.filters : undefined
  const rawNotify = isPlainObject(raw.notify) ? raw.notify : undefined
  const rawBadge = isPlainObject(raw.badge) ? raw.badge : undefined

  const rawLanguage = raw.language
  const language: 'auto' | LocaleCode =
    rawLanguage === 'auto' || (typeof rawLanguage === 'string' && LOCALES.has(rawLanguage as LocaleCode))
      ? (rawLanguage as 'auto' | LocaleCode)
      : DEFAULT_SETTINGS.language

  const rawUpdatedWithin = rawFilters?.updatedWithinDays
  const updatedWithinDays =
    rawUpdatedWithin === null || isNonNegativeFinite(rawUpdatedWithin)
      ? rawUpdatedWithin
      : DEFAULT_SETTINGS.filters.updatedWithinDays

  return {
    enabledSources: sanitizeEnabledSources(raw.enabledSources),
    sort: {
      key: pickEnum(rawSort?.key, SORT_KEYS, DEFAULT_SETTINGS.sort.key),
      dir: pickEnum(rawSort?.dir, SORT_DIRS, DEFAULT_SETTINGS.sort.dir),
    },
    filters: {
      locales: isStringArray(rawFilters?.locales)
        ? [...rawFilters.locales]
        : [...DEFAULT_SETTINGS.filters.locales],
      minTotalInstalls: isNonNegativeFinite(rawFilters?.minTotalInstalls)
        ? rawFilters.minTotalInstalls
        : DEFAULT_SETTINGS.filters.minTotalInstalls,
      updatedWithinDays,
    },
    theme: pickEnum(raw.theme, THEMES, DEFAULT_SETTINGS.theme),
    language,
    notify: {
      mode: pickEnum(rawNotify?.mode, NOTIFY_MODES, DEFAULT_SETTINGS.notify.mode),
      toastSeconds: isNonNegativeFinite(rawNotify?.toastSeconds)
        ? rawNotify.toastSeconds
        : DEFAULT_SETTINGS.notify.toastSeconds,
    },
    badge: {
      corner: pickEnum(rawBadge?.corner, BADGE_CORNERS, DEFAULT_SETTINGS.badge.corner),
      offsetY: isNonNegativeFinite(rawBadge?.offsetY) ? rawBadge.offsetY : DEFAULT_SETTINGS.badge.offsetY,
    },
    disabledHosts: isStringArray(raw.disabledHosts)
      ? [...raw.disabledHosts]
      : [...DEFAULT_SETTINGS.disabledHosts],
  }
}

/** Settings persisted under the key "settings" of the given store. */
export function createSettingsStore(storage: KeyValueStore): SettingsStore {
  const current = signal<Settings>(cloneDefaults())
  // Prevent a slow initial load from overwriting a synchronous update/reset made before ready resolves.
  let mutatedBeforeReady = false

  const ready = (async () => {
    try {
      const persisted = await storage.get<unknown>('settings')
      if (!mutatedBeforeReady && persisted !== undefined) {
        current.value = sanitizeSettings(persisted)
      }
    } catch {
      // Storage errors fall back to defaults.
    }
  })()

  return {
    value: current,
    ready,
    async update(patch: Partial<Settings>): Promise<void> {
      mutatedBeforeReady = true
      const next = sanitizeSettings({ ...current.peek(), ...patch })
      current.value = next
      await storage.set('settings', next)
    },
    async reset(): Promise<void> {
      mutatedBeforeReady = true
      const next = cloneDefaults()
      current.value = next
      await storage.set('settings', next)
    },
  }
}

export function isSourceEnabled(settings: Settings, source: ScriptSource): boolean {
  return settings.enabledSources[source.id] ?? source.defaultEnabled
}

export function isDomainDisabled(settings: Settings, domain: string): boolean {
  return settings.disabledHosts.includes(domain)
}
