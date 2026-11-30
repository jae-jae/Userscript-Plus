import { computed, signal } from '@preact/signals'
import {
  type AppServices,
  type Catalog,
  type CatalogState,
  DEFAULT_SETTINGS,
  en,
  type LocaleCode,
  type MessageParams,
  type QueryInput,
  type ScriptSource,
  type Settings,
  type SettingsStore,
  type SourceProgress,
  SUPPORTED_LOCALES,
  type Translator,
  type UserScript,
} from '@usp/core'

export interface FakeSourceConfig {
  id: string
  name: string
  homepage?: string
  nsfw?: boolean
  defaultEnabled?: boolean
  browseUrl?: (domain: string, locale: LocaleCode) => string
}

export interface FakeServicesOptions {
  host?: string
  domain?: string
  platform?: 'userscript' | 'extension'
  scripts?: UserScript[]
  sources?: FakeSourceConfig[]
  initialSettings?: Partial<Settings>
  pageSize?: number
  delayMs?: number
  exactTotalDelayMs?: number
  failingSourceIds?: string[]
  totalOverride?: number | null
  uiLanguage?: string
  onInstall?: (script: UserScript) => void
  onOpenUrl?: (url: string) => void
}

export interface FakeAppServices extends AppServices {
  installedScripts: UserScript[]
  openedUrls: string[]
  setDelayMs(ms: number): void
  setExactTotalDelayMs(ms: number): void
  resolveExactTotal(overrideTotal?: number): void
  setFailingSources(ids: string[]): void
  setScripts(scripts: UserScript[]): void
}

function primarySubtag(code: string | undefined): string {
  if (!code) return ''
  const [part = ''] = code.trim().toLowerCase().split(/[-_]/)
  return part
}

function mergeSettings(base: Settings, patch: Partial<Settings>): Settings {
  return {
    ...base,
    ...patch,
    enabledSources: patch.enabledSources ?? base.enabledSources,
    sort: patch.sort ?? base.sort,
    filters: patch.filters ?? base.filters,
    notify: patch.notify ?? base.notify,
    badge: patch.badge ?? base.badge,
    disabledHosts: patch.disabledHosts ?? base.disabledHosts,
  }
}

export function createFakeTranslator(
  languageSignal: { readonly value: 'auto' | LocaleCode },
  uiLanguage = 'en',
): Translator {
  const locale = computed<LocaleCode>(() => {
    const pref = languageSignal.value
    if (pref !== 'auto') return pref
    const match = SUPPORTED_LOCALES.find((code) => code.toLowerCase() === uiLanguage.toLowerCase())
    if (match) return match
    const primary = primarySubtag(uiLanguage)
    const primaryMatch = SUPPORTED_LOCALES.find((code) => primarySubtag(code) === primary)
    return primaryMatch ?? 'en'
  })

  const catalogMap = en as Record<string, string>

  const t = (key: string, params?: MessageParams): string => {
    const loc = locale.value
    let template: string | undefined

    if (params && typeof params.count === 'number') {
      try {
        const category = new Intl.PluralRules(loc).select(params.count)
        template = catalogMap[`${key}_${category}`] ?? catalogMap[`${key}_other`]
      } catch {
        template = params.count === 1 ? catalogMap[`${key}_one`] : catalogMap[`${key}_other`]
      }
    }

    template ??= catalogMap[key] ?? key
    if (!params) return template

    return template.replace(/\{(\w+)\}/g, (full, name: string) => {
      const val = params[name]
      return val !== undefined ? String(val) : full
    })
  }

  const formatNumber = (n: number, opts?: { compact?: boolean }): string => {
    try {
      return new Intl.NumberFormat(
        locale.value,
        opts?.compact ? { notation: 'compact', maximumFractionDigits: 1 } : undefined,
      ).format(n)
    } catch {
      return String(n)
    }
  }

  const formatRelative = (iso: string): string => {
    const time = Date.parse(iso)
    if (Number.isNaN(time)) return iso
    const diffSec = Math.round((time - Date.now()) / 1000)
    const absSec = Math.abs(diffSec)

    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
      ['year', 31536000],
      ['month', 2592000],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
      ['second', 1],
    ]

    for (const [unit, secs] of units) {
      if (absSec >= secs || unit === 'second') {
        const val = Math.round(diffSec / secs)
        try {
          return new Intl.RelativeTimeFormat(locale.value, { numeric: 'auto' }).format(val, unit)
        } catch {
          return `${Math.abs(val)} ${unit}${Math.abs(val) === 1 ? '' : 's'} ago`
        }
      }
    }
    return iso
  }

  const formatDate = (iso: string): string => {
    const time = Date.parse(iso)
    if (Number.isNaN(time)) return iso
    try {
      return new Intl.DateTimeFormat(locale.value, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(time))
    } catch {
      return iso
    }
  }

  return {
    t,
    locale,
    formatNumber,
    formatRelative,
    formatDate,
  }
}

export function naiveQuery(items: readonly UserScript[], input: QueryInput): UserScript[] {
  const q = input.search.trim().toLowerCase()
  const { locales, minTotalInstalls, updatedWithinDays } = input.filters
  const wantedLocales = locales.map((l) => primarySubtag(l)).filter(Boolean)
  const cutoffMs = updatedWithinDays !== null ? Date.now() - updatedWithinDays * 86400_000 : null

  const filtered = items.filter((item) => {
    if (q) {
      const hay = [item.name, item.description, ...item.authors.map((a) => a.name)].join('\n').toLowerCase()
      if (!hay.includes(q)) return false
    }

    if (wantedLocales.length > 0) {
      const itemLoc = primarySubtag(item.locale)
      if (!itemLoc || !wantedLocales.includes(itemLoc)) return false
    }

    if (minTotalInstalls > 0 && item.totalInstalls < minTotalInstalls) {
      return false
    }

    if (cutoffMs !== null) {
      const updatedMs = Date.parse(item.updatedAt)
      if (Number.isNaN(updatedMs) || updatedMs < cutoffMs) return false
    }

    return true
  })

  const { key, dir } = input.sort
  const factor = dir === 'asc' ? 1 : -1

  if (key === 'relevance' && !q) {
    return dir === 'asc' ? [...filtered].reverse() : filtered
  }

  return [...filtered].sort((a, b) => {
    let cmp = 0
    switch (key) {
      case 'relevance': {
        const aName = a.name.toLowerCase().includes(q) ? 1 : 0
        const bName = b.name.toLowerCase().includes(q) ? 1 : 0
        cmp = aName - bName || a.dailyInstalls - b.dailyInstalls
        break
      }
      case 'daily':
        cmp = a.dailyInstalls - b.dailyInstalls
        break
      case 'total':
        cmp = a.totalInstalls - b.totalInstalls
        break
      case 'rating': {
        const scoreA = a.fanScore ?? a.ratings.good * 2 + a.ratings.ok - a.ratings.bad * 3
        const scoreB = b.fanScore ?? b.ratings.good * 2 + b.ratings.ok - b.ratings.bad * 3
        cmp = scoreA - scoreB
        break
      }
      case 'updated':
        cmp = Date.parse(a.updatedAt) - Date.parse(b.updatedAt)
        break
      case 'created':
        cmp = Date.parse(a.createdAt) - Date.parse(b.createdAt)
        break
      case 'name':
        cmp = a.name.localeCompare(b.name)
        break
    }
    return cmp * factor
  })
}

export function makeFakeScript(index: number, overrides: Partial<UserScript> = {}): UserScript {
  const now = Date.now()
  const updatedMs = now - index * 86400_000
  const createdMs = updatedMs - 90 * 86400_000
  return {
    sourceId: 'greasyfork',
    id: String(1000 + index),
    name: `Sample Script ${index + 1}`,
    description: `Enhances the page experience for script #${index + 1}.`,
    version: `1.${index % 10}.0`,
    authors: [{ name: `Author ${(index % 7) + 1}`, url: `https://greasyfork.org/users/${index + 1}` }],
    url: `https://greasyfork.org/scripts/${1000 + index}`,
    installUrl: `https://greasyfork.org/scripts/${1000 + index}/code/script.user.js`,
    supportUrl: `https://greasyfork.org/scripts/${1000 + index}/feedback`,
    locale: 'en',
    license: 'MIT',
    codeSize: 4096 + index * 512,
    totalInstalls: 10000 - index * 50,
    dailyInstalls: 200 - index,
    ratings: { good: 40, ok: 5, bad: 1 },
    createdAt: new Date(createdMs).toISOString(),
    updatedAt: new Date(updatedMs).toISOString(),
    ...overrides,
  }
}

export function createFakeServices(options: FakeServicesOptions = {}): FakeAppServices {
  const host = options.host ?? 'gist.github.com'
  const domain = options.domain ?? 'github.com'
  const platform = options.platform ?? 'userscript'
  const pageSize = options.pageSize ?? 25

  let delayMs = options.delayMs ?? 0
  let exactTotalDelayMs = options.exactTotalDelayMs ?? 0
  let totalOverride = options.totalOverride
  let failingSources = new Set(options.failingSourceIds ?? [])
  let allScripts = [...(options.scripts ?? [])]
  let exactTotalTimer: ReturnType<typeof setTimeout> | null = null
  let generation = 0

  const clearExactTotalTimer = () => {
    if (exactTotalTimer !== null) {
      clearTimeout(exactTotalTimer)
      exactTotalTimer = null
    }
  }

  const sourceConfigs: FakeSourceConfig[] = options.sources ?? [
    {
      id: 'greasyfork',
      name: 'Greasy Fork',
      homepage: 'https://greasyfork.org',
      nsfw: false,
      defaultEnabled: true,
    },
    {
      id: 'sleazyfork',
      name: 'Sleazy Fork',
      homepage: 'https://sleazyfork.org',
      nsfw: true,
      defaultEnabled: false,
    },
  ]

  const sources: ScriptSource[] = sourceConfigs.map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    homepage: cfg.homepage ?? `https://${cfg.id}.example`,
    nsfw: cfg.nsfw ?? false,
    defaultEnabled: cfg.defaultEnabled ?? true,
    connectHosts: [],
    list: async (_dom, page) => {
      const items = allScripts.filter((s) => s.sourceId === cfg.id)
      const start = (page - 1) * pageSize
      const slice = items.slice(start, start + pageSize)
      return {
        items: slice,
        page,
        hasMore: start + pageSize < items.length,
      }
    },
    browseUrl: cfg.browseUrl ?? ((dom, loc) => `https://${cfg.id}.org/${loc}/scripts/by-site/${dom}`),
  }))

  const settingsSig = signal<Settings>(mergeSettings(DEFAULT_SETTINGS, options.initialSettings ?? {}))

  const settingsStore: SettingsStore = {
    value: settingsSig,
    ready: Promise.resolve(),
    async update(patch) {
      settingsSig.value = mergeSettings(settingsSig.value, patch)
    },
    async reset() {
      settingsSig.value = {
        ...DEFAULT_SETTINGS,
        enabledSources: { ...DEFAULT_SETTINGS.enabledSources },
        sort: { ...DEFAULT_SETTINGS.sort },
        filters: { ...DEFAULT_SETTINGS.filters, locales: [] },
        notify: { ...DEFAULT_SETTINGS.notify },
        badge: { ...DEFAULT_SETTINGS.badge },
        disabledHosts: [],
      }
    },
  }

  const languageSignal = computed(() => settingsSig.value.language)
  const i18n = createFakeTranslator(languageSignal, options.uiLanguage ?? 'en')

  const catalogState = signal<CatalogState>({
    status: 'idle',
    items: [],
    total: null,
    hasMore: false,
    loadingMore: false,
    error: null,
    sources: [],
  })

  const waitDelay = async () => {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }

  const enabledSourceList = () =>
    sources.filter((s) => settingsSig.value.enabledSources[s.id] ?? s.defaultEnabled)

  const pageMap = new Map<string, number>()

  const computeExactTotal = (progress: SourceProgress[], allFailed: boolean): number | null => {
    if (totalOverride !== undefined) return totalOverride
    const knownTotals = progress
      .filter((p) => p.error === null)
      .map((p) => allScripts.filter((s) => s.sourceId === p.sourceId).length)
    if (knownTotals.length > 0) {
      return knownTotals.reduce((acc, n) => acc + n, 0)
    }
    return allFailed ? null : 0
  }

  const resolveExactTotal = (overrideTotal?: number) => {
    clearExactTotalTimer()
    if (overrideTotal !== undefined) {
      totalOverride = overrideTotal
    }
    const current = catalogState.value
    if (current.status !== 'ready') return
    const nextTotal = computeExactTotal(current.sources, false)
    catalogState.value = {
      ...current,
      total: nextTotal,
      totalExact: true,
      sources: current.sources.map((p) => {
        if (p.error !== null) return p
        return {
          ...p,
          total: allScripts.filter((s) => s.sourceId === p.sourceId).length,
        }
      }),
    }
  }

  const loadPages = async (reset: boolean) => {
    const enabled = enabledSourceList()
    if (reset) {
      generation += 1
      clearExactTotalTimer()
      pageMap.clear()
      catalogState.value = {
        status: 'loading',
        items: [],
        total: null,
        hasMore: false,
        loadingMore: false,
        error: null,
        sources: enabled.map((s) => ({
          sourceId: s.id,
          loadedPages: 0,
          hasMore: true,
          total: null,
          error: null,
        })),
      }
    } else {
      catalogState.value = {
        ...catalogState.value,
        loadingMore: true,
      }
    }

    const runGeneration = generation
    await waitDelay()
    if (runGeneration !== generation) return

    const prevItems = reset ? [] : [...catalogState.value.items]
    const seen = new Set(prevItems.map((s) => `${s.sourceId}:${s.id}`))
    const nextProgress: SourceProgress[] = []

    for (const src of enabled) {
      const prevProg = catalogState.value.sources.find((p) => p.sourceId === src.id)
      const currentPage = pageMap.get(src.id) ?? 0
      const srcItems = allScripts.filter((s) => s.sourceId === src.id)

      if (failingSources.has(src.id)) {
        nextProgress.push({
          sourceId: src.id,
          loadedPages: currentPage,
          hasMore: false,
          total: null,
          error: `Network error from ${src.name}`,
        })
        continue
      }

      if (!reset && prevProg && !prevProg.hasMore) {
        nextProgress.push(prevProg)
        continue
      }

      const nextPage = currentPage + 1
      pageMap.set(src.id, nextPage)
      const start = (nextPage - 1) * pageSize
      const pageItems = srcItems.slice(start, start + pageSize)
      for (const item of pageItems) {
        const key = `${item.sourceId}:${item.id}`
        if (!seen.has(key)) {
          seen.add(key)
          prevItems.push(item)
        }
      }

      nextProgress.push({
        sourceId: src.id,
        loadedPages: nextPage,
        hasMore: start + pageSize < srcItems.length,
        total: srcItems.length,
        error: null,
      })
    }

    const allFailed =
      enabled.length > 0 && nextProgress.every((p) => p.error !== null) && prevItems.length === 0
    const anyHasMore = nextProgress.some((p) => p.hasMore)
    const shouldStayPending =
      !allFailed && anyHasMore && (reset ? exactTotalDelayMs !== 0 : catalogState.value.totalExact === false)

    if (!shouldStayPending) {
      clearExactTotalTimer()
    }

    const finalProgress = shouldStayPending
      ? nextProgress.map((p) => (p.hasMore ? { ...p, total: null } : p))
      : nextProgress

    const lowerBoundTotal = finalProgress
      .filter((p) => p.error === null)
      .reduce((acc, p) => {
        if (!p.hasMore) {
          return acc + allScripts.filter((s) => s.sourceId === p.sourceId).length
        }
        return acc + prevItems.filter((item) => item.sourceId === p.sourceId).length
      }, 0)

    const computedTotal = allFailed
      ? null
      : shouldStayPending
        ? lowerBoundTotal
        : computeExactTotal(finalProgress, false)

    catalogState.value = {
      status: allFailed ? 'error' : 'ready',
      items: prevItems,
      total: computedTotal,
      totalExact: !shouldStayPending,
      hasMore: anyHasMore,
      loadingMore: false,
      error: allFailed
        ? finalProgress
            .map((p) => p.error)
            .filter(Boolean)
            .join('; ')
        : null,
      sources: finalProgress,
    }

    if (reset && shouldStayPending && exactTotalDelayMs > 0 && Number.isFinite(exactTotalDelayMs)) {
      exactTotalTimer = setTimeout(() => {
        exactTotalTimer = null
        if (runGeneration !== generation) return
        resolveExactTotal()
      }, exactTotalDelayMs)
    }
  }

  let initialized = false

  const catalog: Catalog = {
    state: catalogState,
    async init() {
      if (initialized) return
      initialized = true
      await loadPages(true)
    },
    async loadMore() {
      if (catalogState.value.status === 'loading' || catalogState.value.loadingMore) return
      if (!catalogState.value.hasMore) return
      await loadPages(false)
    },
    async loadAll() {
      while (catalogState.value.hasMore && !catalogState.value.error) {
        await loadPages(false)
      }
    },
    async reload() {
      initialized = true
      await loadPages(true)
    },
  }

  const installedScripts: UserScript[] = []
  const openedUrls: string[] = []

  return {
    host,
    domain,
    platform,
    settings: settingsStore,
    catalog,
    query: naiveQuery,
    i18n,
    sources,
    installedScripts,
    openedUrls,
    install(script) {
      installedScripts.push(script)
      options.onInstall?.(script)
    },
    openUrl(url) {
      openedUrls.push(url)
      options.onOpenUrl?.(url)
    },
    setDelayMs(ms) {
      delayMs = ms
    },
    setExactTotalDelayMs(ms) {
      exactTotalDelayMs = ms
    },
    resolveExactTotal(overrideTotal) {
      resolveExactTotal(overrideTotal)
    },
    setFailingSources(ids) {
      failingSources = new Set(ids)
    },
    setScripts(scripts) {
      allScripts = [...scripts]
    },
  }
}
