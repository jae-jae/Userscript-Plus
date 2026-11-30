import { effect, type ReadonlySignal, signal } from '@preact/signals-core'
import { isSourceEnabled } from './settings'
import { namespacedStore } from './storage'
import type {
  Catalog,
  CatalogState,
  KeyValueStore,
  LocaleCode,
  PlatformAdapter,
  ScriptSource,
  SettingsStore,
  SourceContext,
  SourcePage,
  SourceProgress,
  UserScript,
} from './types'

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000

export interface CreateCatalogOptions {
  domain: string
  sources: readonly ScriptSource[]
  settings: SettingsStore
  adapter: PlatformAdapter
  locale: ReadonlySignal<LocaleCode>
  /** Page-cache lifetime; default 6 hours. */
  cacheTtlMs?: number
}

interface CachedPage {
  at: number
  page: SourcePage
}

interface SourceBucket {
  source: ScriptSource
  items: UserScript[]
  seenKeys: Set<string>
  loadedPages: number
  hasMore: boolean
  total: number | null
  totalExact: boolean
  error: string | null
  page1Settled: boolean
  pendingCount: number | null
}

function scriptKey(script: UserScript): string {
  return `${script.sourceId}:${script.id}`
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function appendUniqueItems(bucket: SourceBucket, pageItems: readonly UserScript[]): void {
  for (const item of pageItems) {
    const key = scriptKey(item)
    if (!bucket.seenKeys.has(key)) {
      bucket.seenKeys.add(key)
      bucket.items.push(item)
    }
  }
}

function collectItems(buckets: readonly SourceBucket[]): UserScript[] {
  const seen = new Set<string>()
  const items: UserScript[] = []
  for (const bucket of buckets) {
    for (const item of bucket.items) {
      const key = scriptKey(item)
      if (!seen.has(key)) {
        seen.add(key)
        items.push(item)
      }
    }
  }
  return items
}

function toSourceProgress(bucket: SourceBucket): SourceProgress {
  return {
    sourceId: bucket.source.id,
    loadedPages: bucket.loadedPages,
    hasMore: bucket.hasMore,
    total: bucket.total,
    error: bucket.error,
  }
}

function computeTotal(buckets: readonly SourceBucket[]): number {
  let sum = 0
  for (const bucket of buckets) {
    sum += bucket.total ?? bucket.items.length
  }
  return sum
}

function computeTotalExact(buckets: readonly SourceBucket[]): boolean {
  if (buckets.length === 0) return true
  let hasLoadedSource = false
  for (const bucket of buckets) {
    // Sources that failed on page 1 contribute 0 items and are excluded from exactness.
    if (bucket.error !== null && bucket.loadedPages === 0) {
      continue
    }
    hasLoadedSource = true
    if (!bucket.totalExact) {
      return false
    }
  }
  return hasLoadedSource
}

/** Loads scripts for one domain across the enabled sources, with a storage-backed page cache. */
export function createCatalog(options: CreateCatalogOptions): Catalog {
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS
  const catalogCache = namespacedStore(options.adapter.storage, 'usp:catalog')
  const sourceCaches = new Map<string, KeyValueStore>()

  const getSourceCache = (sourceId: string): KeyValueStore => {
    let cache = sourceCaches.get(sourceId)
    if (!cache) {
      cache = namespacedStore(options.adapter.storage, `usp:source:${sourceId}`)
      sourceCaches.set(sourceId, cache)
    }
    return cache
  }

  const state = signal<CatalogState>({
    status: 'idle',
    items: [],
    total: null,
    totalExact: false,
    hasMore: false,
    loadingMore: false,
    error: null,
    sources: [],
  })

  let initialized = false
  let generation = 0
  let controller: AbortController | null = null
  let buckets: SourceBucket[] = []
  let activeLocale: LocaleCode = options.locale.peek()
  let bypassCacheForCycle = false
  let initPromise: Promise<void> | null = null
  let loadMorePromise: Promise<void> | null = null

  const makeContext = (sourceId: string, locale: LocaleCode, signalValue: AbortSignal): SourceContext => ({
    http: options.adapter.http,
    cache: getSourceCache(sourceId),
    locale,
    signal: signalValue,
  })

  const fetchPage = async (
    source: ScriptSource,
    pageNumber: number,
    locale: LocaleCode,
    ctx: SourceContext,
    bypassCache: boolean,
  ): Promise<SourcePage> => {
    const key = `${source.id}:${locale}:${options.domain}:p${pageNumber}`

    if (!bypassCache) {
      try {
        const cached = await catalogCache.get<CachedPage>(key)
        if (cached && typeof cached.at === 'number' && Date.now() - cached.at < cacheTtlMs) {
          return cached.page
        }
      } catch {
        // Ignore cache read failures and fetch from network.
      }
    }

    const page = await source.list(options.domain, pageNumber, ctx)
    try {
      await catalogCache.set<CachedPage>(key, { at: Date.now(), page })
    } catch {
      // Ignore cache write failures.
    }
    return page
  }

  const runInitialLoad = (bypassCache: boolean): Promise<void> => {
    controller?.abort()
    controller = new AbortController()
    const myController = controller
    const myGen = ++generation
    loadMorePromise = null
    bypassCacheForCycle = bypassCache

    const currentSettings = options.settings.value.peek()
    const locale = options.locale.peek()
    activeLocale = locale
    const enabledSources = options.sources.filter((s) => isSourceEnabled(currentSettings, s))

    buckets = enabledSources.map((source) => ({
      source,
      items: [],
      seenKeys: new Set<string>(),
      loadedPages: 0,
      hasMore: false,
      total: null,
      totalExact: false,
      error: null,
      page1Settled: false,
      pendingCount: null,
    }))

    if (enabledSources.length === 0) {
      state.value = {
        status: 'ready',
        items: [],
        total: 0,
        totalExact: true,
        hasMore: false,
        loadingMore: false,
        error: null,
        sources: [],
      }
      const resolved = Promise.resolve()
      initPromise = resolved
      return resolved
    }

    state.value = {
      status: 'loading',
      items: [],
      total: null,
      totalExact: false,
      hasMore: false,
      loadingMore: false,
      error: null,
      sources: buckets.map(toSourceProgress),
    }

    const myBuckets = buckets
    let initialSettled = false

    const startCount = (bucket: SourceBucket, ctx: SourceContext): void => {
      const countFn = bucket.source.count
      if (!countFn) return

      void (async () => {
        try {
          const count = await countFn(options.domain, ctx)
          if (myGen !== generation) return
          if (typeof count !== 'number' || !Number.isFinite(count)) return

          bucket.pendingCount = count
          if (!bucket.page1Settled) return
          if (!bucket.hasMore || bucket.error !== null || bucket.totalExact) return

          bucket.total = count
          bucket.totalExact = true
          if (!initialSettled) return

          const latest = state.peek()
          state.value = {
            ...latest,
            total: computeTotal(myBuckets),
            totalExact: computeTotalExact(myBuckets),
            sources: myBuckets.map(toSourceProgress),
          }
        } catch {
          // Ignore count failures; keep estimate and totalExact = false.
        }
      })()
    }

    const promise = (async () => {
      await Promise.all(
        myBuckets.map(async (bucket) => {
          const ctx = makeContext(bucket.source.id, locale, myController.signal)
          startCount(bucket, ctx)
          try {
            const page = await fetchPage(bucket.source, 1, locale, ctx, bypassCache)
            if (myGen !== generation) return

            appendUniqueItems(bucket, page.items)
            bucket.loadedPages = 1
            bucket.hasMore = page.hasMore
            bucket.error = null
            bucket.page1Settled = true

            if (!page.hasMore) {
              bucket.total = bucket.items.length
              bucket.totalExact = true
            } else if (bucket.pendingCount !== null) {
              bucket.total = bucket.pendingCount
              bucket.totalExact = true
            } else {
              bucket.total = null
              bucket.totalExact = false
            }
          } catch (err) {
            if (myGen !== generation) return
            bucket.error = toErrorMessage(err)
            bucket.hasMore = false
            bucket.total = null
            bucket.totalExact = false
            bucket.page1Settled = true
          }
        }),
      )

      if (myGen !== generation) return
      initialSettled = true

      const allFailed = myBuckets.length > 0 && myBuckets.every((b) => b.error !== null)
      state.value = {
        status: allFailed ? 'error' : 'ready',
        items: collectItems(myBuckets),
        total: allFailed ? null : computeTotal(myBuckets),
        totalExact: allFailed ? false : computeTotalExact(myBuckets),
        hasMore: myBuckets.some((b) => b.hasMore),
        loadingMore: false,
        error: allFailed ? (myBuckets[0]?.error ?? null) : null,
        sources: myBuckets.map(toSourceProgress),
      }
    })()

    initPromise = promise
    return promise
  }

  let firstEffectRun = true
  let lastEffectKey = ''

  effect(() => {
    const currentSettings = options.settings.value.value
    const currentLocale = options.locale.value
    const enabledKey = options.sources
      .filter((s) => isSourceEnabled(currentSettings, s))
      .map((s) => s.id)
      .join('\0')
    const key = `${currentLocale}\0${enabledKey}`

    if (firstEffectRun) {
      firstEffectRun = false
      lastEffectKey = key
      return
    }
    if (key === lastEffectKey) return
    lastEffectKey = key

    if (!initialized) return
    void runInitialLoad(false)
  })

  const loadMore = (): Promise<void> => {
    const current = state.peek()
    if (current.status === 'idle' || current.status === 'loading') {
      return Promise.resolve()
    }
    if (loadMorePromise || current.loadingMore || !current.hasMore) {
      return Promise.resolve()
    }

    const myGen = generation
    const myController = controller ?? new AbortController()
    const locale = activeLocale
    const targets = buckets.filter((b) => b.hasMore)
    if (targets.length === 0) return Promise.resolve()

    state.value = {
      ...current,
      loadingMore: true,
    }

    const promise = (async () => {
      await Promise.all(
        targets.map(async (bucket) => {
          const nextPage = bucket.loadedPages + 1
          const ctx = makeContext(bucket.source.id, locale, myController.signal)
          try {
            const page = await fetchPage(bucket.source, nextPage, locale, ctx, bypassCacheForCycle)
            if (myGen !== generation) return

            appendUniqueItems(bucket, page.items)
            bucket.loadedPages = nextPage
            bucket.hasMore = page.hasMore
            bucket.error = null
            if (!page.hasMore) {
              bucket.total = bucket.items.length
              bucket.totalExact = true
            }
          } catch (err) {
            if (myGen !== generation) return
            bucket.error = toErrorMessage(err)
            bucket.hasMore = false
          }
        }),
      )

      if (myGen !== generation) return

      const latest = state.peek()
      state.value = {
        ...latest,
        items: collectItems(buckets),
        total: computeTotal(buckets),
        totalExact: computeTotalExact(buckets),
        hasMore: buckets.some((b) => b.hasMore),
        loadingMore: false,
        sources: buckets.map(toSourceProgress),
      }
    })().finally(() => {
      if (loadMorePromise === promise) {
        loadMorePromise = null
      }
    })

    loadMorePromise = promise
    return promise
  }

  return {
    state,
    init(): Promise<void> {
      if (initialized && initPromise) {
        return initPromise
      }
      initialized = true
      return runInitialLoad(false)
    },
    loadMore,
    async loadAll(): Promise<void> {
      if (initPromise) {
        await initPromise
      }
      while (state.peek().hasMore) {
        if (loadMorePromise) {
          await loadMorePromise
        } else {
          await loadMore()
        }
      }
    },
    reload(): Promise<void> {
      initialized = true
      return runInitialLoad(true)
    },
  }
}
