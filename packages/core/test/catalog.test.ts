import { effect, signal } from '@preact/signals-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createCatalog,
  createSettingsStore,
  type LocaleCode,
  memoryStore,
  namespacedStore,
  type PlatformAdapter,
  type ScriptSource,
  type SourceContext,
  type SourcePage,
  type UserScript,
} from '../src/index'

function makeScript(sourceId: string, id: string, overrides: Partial<UserScript> = {}): UserScript {
  return {
    sourceId,
    id,
    name: `Script ${sourceId}:${id}`,
    description: 'desc',
    version: '1.0.0',
    authors: [{ name: 'Author', url: 'https://example.com/u/1' }],
    url: `https://example.com/${id}`,
    installUrl: `https://example.com/${id}.user.js`,
    totalInstalls: 100,
    dailyInstalls: 10,
    ratings: { good: 5, ok: 0, bad: 0 },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeAdapter(storage = memoryStore()): PlatformAdapter {
  return {
    kind: 'extension',
    storage,
    http: { getJson: vi.fn() },
    openUrl: vi.fn(),
    uiLanguage: () => 'en-US',
  }
}

describe('createCatalog', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-01T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns ready, empty, total 0 when zero sources are enabled', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const disabledSource: ScriptSource = {
      id: 'sf',
      name: 'SF',
      homepage: 'https://sf.example',
      nsfw: true,
      defaultEnabled: false,
      connectHosts: [],
      list: vi.fn(),
      browseUrl: () => 'https://sf.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [disabledSource],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    expect(catalog.state.value.status).toBe('idle')
    expect(catalog.state.value.total).toBeNull()
    expect(catalog.state.value.totalExact).toBe(false)

    await catalog.init()
    expect(catalog.state.value).toEqual({
      status: 'ready',
      items: [],
      total: 0,
      totalExact: true,
      hasMore: false,
      loadingMore: false,
      error: null,
      sources: [],
    })
    expect(disabledSource.list).not.toHaveBeenCalled()
  })

  it('uses page-1 cache hit/miss/TTL expiry and hands namespaced ctx.cache to sources', async () => {
    const storage = memoryStore()
    const adapter = makeAdapter(storage)
    const settings = createSettingsStore(namespacedStore(storage, 'usp'))
    await settings.ready

    let seenCtx: SourceContext | undefined
    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async (_domain, page, ctx) => {
        seenCtx = ctx
        await ctx.cache.set('meta', { ok: true })
        return { items: [makeScript('gf', `p${page}`)], page, hasMore: false }
      }),
      browseUrl: () => 'https://gf.example',
    }

    const ttlMs = 1000
    const catalog1 = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
      cacheTtlMs: ttlMs,
    })

    // Concurrent init calls share one promise
    await Promise.all([catalog1.init(), catalog1.init()])
    expect(s1.list).toHaveBeenCalledTimes(1)
    expect(await storage.get('usp:source:gf:meta')).toEqual({ ok: true })
    expect(seenCtx?.locale).toBe('en')
    expect(await storage.get('usp:catalog:gf:en:github.com:p1')).toBeDefined()

    // Second catalog before TTL expiry hits cache
    vi.advanceTimersByTime(500)
    const catalog2 = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
      cacheTtlMs: ttlMs,
    })
    await catalog2.init()
    expect(s1.list).toHaveBeenCalledTimes(1)
    expect(catalog2.state.value.items).toHaveLength(1)

    // Third catalog after TTL expiry misses cache
    vi.advanceTimersByTime(500)
    const catalog3 = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
      cacheTtlMs: ttlMs,
    })
    await catalog3.init()
    expect(s1.list).toHaveBeenCalledTimes(2)
  })

  it('computes exact total for single page, uses count() when hasMore, and updates total after loadAll', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async (_d, page) => {
        if (page === 1) {
          return { items: [makeScript('gf', '1'), makeScript('gf', '2')], page: 1, hasMore: true }
        }
        return { items: [makeScript('gf', '3')], page: 2, hasMore: false }
      }),
      count: vi.fn(async () => 99),
      browseUrl: () => 'https://gf.example',
    }

    const s2: ScriptSource = {
      id: 'other',
      name: 'Other',
      homepage: 'https://other.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async () => ({ items: [makeScript('other', '10')], page: 1, hasMore: false })),
      count: vi.fn(async () => 500),
      browseUrl: () => 'https://other.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1, s2],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    await catalog.init()
    // s1 hasMore=true -> count()=99; s2 hasMore=false -> exact items.length=1 (count() started in parallel, 500 ignored)
    expect(s1.count).toHaveBeenCalledTimes(1)
    expect(s2.count).toHaveBeenCalledTimes(1)
    expect(catalog.state.value.total).toBe(100)
    expect(catalog.state.value.totalExact).toBe(true)
    expect(catalog.state.value.hasMore).toBe(true)

    await catalog.loadAll()
    // After all pages loaded, s1 total becomes exact loaded count (3) -> 3 + 1 = 4
    expect(catalog.state.value.total).toBe(4)
    expect(catalog.state.value.totalExact).toBe(true)
    expect(catalog.state.value.items.map((i) => `${i.sourceId}:${i.id}`)).toEqual([
      'gf:1',
      'gf:2',
      'gf:3',
      'other:10',
    ])
    expect(catalog.state.value.hasMore).toBe(false)
  })

  it('ignores concurrent loadMore calls while already loadingMore', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    let resolvePage2!: (page: SourcePage) => void
    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn((_d, page) => {
        if (page === 1) {
          return Promise.resolve({ items: [makeScript('gf', '1')], page: 1, hasMore: true })
        }
        return new Promise<SourcePage>((resolve) => {
          resolvePage2 = resolve
        })
      }),
      browseUrl: () => 'https://gf.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    await catalog.init()
    const p1 = catalog.loadMore()
    expect(catalog.state.value.loadingMore).toBe(true)
    const p2 = catalog.loadMore() // no-op while loading
    await p2
    expect(s1.list).toHaveBeenCalledTimes(2) // still only page 1 and page 2

    resolvePage2({ items: [makeScript('gf', '2')], page: 2, hasMore: false })
    await p1
    expect(catalog.state.value.loadingMore).toBe(false)
    expect(catalog.state.value.items).toHaveLength(2)

    // No-op when hasMore is false
    await catalog.loadMore()
    expect(s1.list).toHaveBeenCalledTimes(2)
  })

  it('handles per-source failure, all-failed status, loadMore failure, and dedupe', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const failing: ScriptSource = {
      id: 'bad',
      name: 'Bad',
      homepage: 'https://bad.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async () => {
        throw new Error('network down')
      }),
      browseUrl: () => 'https://bad.example',
    }

    const dupAndFailPage2: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async (_d, page) => {
        if (page === 1) {
          return {
            items: [makeScript('gf', '1'), makeScript('gf', '1'), makeScript('gf', '2')],
            page: 1,
            hasMore: true,
          }
        }
        throw new Error('page 2 failed')
      }),
      browseUrl: () => 'https://gf.example',
    }

    // All-failed case
    const allBadCatalog = createCatalog({
      domain: 'github.com',
      sources: [failing],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })
    await allBadCatalog.init()
    expect(allBadCatalog.state.value.status).toBe('error')
    expect(allBadCatalog.state.value.error).toBe('network down')
    expect(allBadCatalog.state.value.total).toBeNull()

    // Multiple enabled sources all failing -> status error, total null
    const failing2: ScriptSource = {
      ...failing,
      id: 'bad2',
      name: 'Bad 2',
      list: vi.fn(async () => {
        throw new Error('timeout')
      }),
    }
    const multiBadCatalog = createCatalog({
      domain: 'github.com',
      sources: [failing, failing2],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })
    await multiBadCatalog.init()
    expect(multiBadCatalog.state.value.status).toBe('error')
    expect(multiBadCatalog.state.value.total).toBeNull()

    // Partial failure + dedupe + loadMore failure
    const mixedCatalog = createCatalog({
      domain: 'github.com',
      sources: [failing, dupAndFailPage2],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })
    await mixedCatalog.init()
    expect(mixedCatalog.state.value.status).toBe('ready')
    expect(mixedCatalog.state.value.error).toBeNull()
    expect(mixedCatalog.state.value.total).toBe(2)
    expect(mixedCatalog.state.value.items.map((i) => i.id)).toEqual(['1', '2'])
    expect(mixedCatalog.state.value.sources[0]?.error).toBe('network down')

    await mixedCatalog.loadMore()
    expect(mixedCatalog.state.value.status).toBe('ready')
    expect(mixedCatalog.state.value.total).toBe(2)
    expect(mixedCatalog.state.value.sources[1]?.error).toBe('page 2 failed')
    expect(mixedCatalog.state.value.sources[1]?.hasMore).toBe(false)
    expect(mixedCatalog.state.value.hasMore).toBe(false)
  })

  it('aborts in-flight requests on reload, bypasses cache reads, and overwrites cache', async () => {
    const storage = memoryStore()
    const adapter = makeAdapter(storage)
    const settings = createSettingsStore(namespacedStore(storage, 'usp'))
    await settings.ready

    const signals: Array<AbortSignal | undefined> = []
    let version = 1
    let rejectFirst!: (reason?: unknown) => void

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn((_d, _page, ctx) => {
        signals.push(ctx.signal)
        if (signals.length === 1) {
          return new Promise<SourcePage>((_resolve, reject) => {
            rejectFirst = reject
            ctx.signal?.addEventListener('abort', () => reject(new Error('aborted')))
          })
        }
        return Promise.resolve({
          items: [makeScript('gf', `v${version}`)],
          page: 1,
          hasMore: false,
        })
      }),
      browseUrl: () => 'https://gf.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    const firstInit = catalog.init()
    await vi.waitFor(() => expect(signals).toHaveLength(1))
    expect(signals[0]?.aborted).toBe(false)

    version = 2
    await catalog.reload()
    expect(signals[0]?.aborted).toBe(true)
    await firstInit

    expect(catalog.state.value.items.map((i) => i.id)).toEqual(['v2'])

    // Subsequent reload bypasses cache and overwrites cached entry
    version = 3
    await catalog.reload()
    expect(catalog.state.value.items.map((i) => i.id)).toEqual(['v3'])
    const cached = await storage.get<{ at: number; page: SourcePage }>('usp:catalog:gf:en:github.com:p1')
    expect(cached?.page.items[0]?.id).toBe('v3')
    void rejectFirst
  })

  it('re-initializes automatically when enabledSources or locale changes after init', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async (_d, _p, ctx) => ({
        items: [makeScript('gf', `gf-${ctx.locale}`)],
        page: 1,
        hasMore: false,
      })),
      browseUrl: () => 'https://gf.example',
    }

    const s2: ScriptSource = {
      id: 'sf',
      name: 'SF',
      homepage: 'https://sf.example',
      nsfw: true,
      defaultEnabled: false,
      connectHosts: [],
      list: vi.fn(async (_d, _p, ctx) => ({
        items: [makeScript('sf', `sf-${ctx.locale}`)],
        page: 1,
        hasMore: false,
      })),
      browseUrl: () => 'https://sf.example',
    }

    const locale = signal<LocaleCode>('en')
    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1, s2],
      settings,
      adapter,
      locale,
    })

    // Changing settings before init does not trigger init
    await settings.update({ theme: 'dark' })
    expect(s1.list).not.toHaveBeenCalled()

    await catalog.init()
    expect(s1.list).toHaveBeenCalledTimes(1)
    expect(s2.list).not.toHaveBeenCalled()

    // Unrelated settings change does NOT re-initialize
    await settings.update({ theme: 'light' })
    await Promise.resolve()
    expect(s1.list).toHaveBeenCalledTimes(1)

    // Enabling s2 triggers automatic re-init
    await settings.update({ enabledSources: { sf: true } })
    await vi.waitFor(() => {
      expect(catalog.state.value.items.map((i) => i.sourceId)).toEqual(['gf', 'sf'])
    })
    expect(s2.list).toHaveBeenCalledTimes(1)

    // Changing locale triggers automatic re-init
    locale.value = 'ja'
    await vi.waitFor(() => {
      expect(catalog.state.value.items.map((i) => i.id)).toEqual(['gf-ja', 'sf-ja'])
    })
  })

  it('resolves init() before a slow count(), shows estimate with totalExact: false, then updates via signal', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const page1Def = deferred<SourcePage>()
    const countDef = deferred<number | null>()

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(() => page1Def.promise),
      count: vi.fn(() => countDef.promise),
      browseUrl: () => 'https://gf.example',
    }

    const catalog = createCatalog({
      domain: 'v2ex.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    const observed: Array<{ status: string; total: number | null; totalExact?: boolean }> = []
    const dispose = effect(() => {
      const s = catalog.state.value
      observed.push({ status: s.status, total: s.total, totalExact: s.totalExact })
    })

    const initPromise = catalog.init()
    expect(catalog.state.value.status).toBe('loading')
    expect(catalog.state.value.totalExact).toBe(false)

    // Both list(1) and count() were kicked off concurrently
    await vi.waitFor(() => {
      expect(s1.list).toHaveBeenCalledTimes(1)
      expect(s1.count).toHaveBeenCalledTimes(1)
    })

    // Page 1 settles while count() is still pending -> init() resolves immediately
    page1Def.resolve({
      items: [makeScript('gf', '1'), makeScript('gf', '2')],
      page: 1,
      hasMore: true,
    })
    await initPromise

    expect(catalog.state.value.status).toBe('ready')
    expect(catalog.state.value.total).toBe(2)
    expect(catalog.state.value.totalExact).toBe(false)
    expect(catalog.state.value.hasMore).toBe(true)

    // Slow count() finally resolves -> signal updates to exact total
    countDef.resolve(147)
    await vi.waitFor(() => {
      expect(catalog.state.value.totalExact).toBe(true)
    })
    expect(catalog.state.value.total).toBe(147)
    expect(catalog.state.value.sources[0]?.total).toBe(147)
    expect(observed).toEqual([
      { status: 'idle', total: null, totalExact: false },
      { status: 'loading', total: null, totalExact: false },
      { status: 'ready', total: 2, totalExact: false },
      { status: 'ready', total: 147, totalExact: true },
    ])

    dispose()
  })

  it('uses count() immediately when count() resolves before page 1 settles', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const page1Def = deferred<SourcePage>()
    const countDef = deferred<number | null>()

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(() => page1Def.promise),
      count: vi.fn(() => countDef.promise),
      browseUrl: () => 'https://gf.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    const initPromise = catalog.init()
    await vi.waitFor(() => expect(s1.count).toHaveBeenCalledTimes(1))

    // Count resolves before page 1 settles; state stays loading until page 1 settles
    countDef.resolve(88)
    await Promise.resolve()
    expect(catalog.state.value.status).toBe('loading')

    page1Def.resolve({ items: [makeScript('gf', '1')], page: 1, hasMore: true })
    await initPromise

    expect(catalog.state.value.status).toBe('ready')
    expect(catalog.state.value.total).toBe(88)
    expect(catalog.state.value.totalExact).toBe(true)
  })

  it('treats hasMore: false as exact without waiting for count() and ignores its eventual result', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const countDef = deferred<number | null>()

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async () => ({
        items: [makeScript('gf', '1'), makeScript('gf', '2')],
        page: 1,
        hasMore: false,
      })),
      count: vi.fn(() => countDef.promise),
      browseUrl: () => 'https://gf.example',
    }

    const catalog = createCatalog({
      domain: 'example.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    let stateUpdates = 0
    const dispose = effect(() => {
      void catalog.state.value
      stateUpdates++
    })

    await catalog.init()
    expect(catalog.state.value.status).toBe('ready')
    expect(catalog.state.value.total).toBe(2)
    expect(catalog.state.value.totalExact).toBe(true)

    const updatesBeforeLateCount = stateUpdates
    // Even if count() later resolves with a different number, it is ignored
    countDef.resolve(500)
    await Promise.resolve()
    await Promise.resolve()

    expect(catalog.state.value.total).toBe(2)
    expect(catalog.state.value.totalExact).toBe(true)
    expect(stateUpdates).toBe(updatesBeforeLateCount)
    dispose()
  })

  it('keeps estimate with totalExact: false when count() rejects or resolves to null', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const countRejectDef = deferred<number | null>()
    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async () => ({
        items: [makeScript('gf', '1'), makeScript('gf', '2'), makeScript('gf', '3')],
        page: 1,
        hasMore: true,
      })),
      count: vi.fn(() => countRejectDef.promise),
      browseUrl: () => 'https://gf.example',
    }

    const catalog1 = createCatalog({
      domain: 'reject.example',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    await catalog1.init()
    expect(catalog1.state.value.total).toBe(3)
    expect(catalog1.state.value.totalExact).toBe(false)

    countRejectDef.reject(new Error('count failed'))
    await Promise.resolve()
    await Promise.resolve()

    expect(catalog1.state.value.status).toBe('ready')
    expect(catalog1.state.value.error).toBeNull()
    expect(catalog1.state.value.total).toBe(3)
    expect(catalog1.state.value.totalExact).toBe(false)

    const countNullDef = deferred<number | null>()
    const s2: ScriptSource = {
      ...s1,
      count: vi.fn(() => countNullDef.promise),
    }
    const catalog2 = createCatalog({
      domain: 'null.example',
      sources: [s2],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    await catalog2.init()
    countNullDef.resolve(null)
    await Promise.resolve()
    await Promise.resolve()

    expect(catalog2.state.value.status).toBe('ready')
    expect(catalog2.state.value.error).toBeNull()
    expect(catalog2.state.value.total).toBe(3)
    expect(catalog2.state.value.totalExact).toBe(false)
  })

  it('ignores late count() results from a previous generation after reload() or re-init', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const countGen1 = deferred<number | null>()
    const countGen2 = deferred<number | null>()
    const countGen3 = deferred<number | null>()
    const countDefs = [countGen1, countGen2, countGen3]
    let callIdx = 0

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async (_d, _p, ctx) => ({
        items: [makeScript('gf', `${ctx.locale}-1`)],
        page: 1,
        hasMore: true,
      })),
      count: vi.fn(() => countDefs[callIdx++]?.promise ?? Promise.resolve(null)),
      browseUrl: () => 'https://gf.example',
    }

    const locale = signal<LocaleCode>('en')
    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale,
    })

    await catalog.init()
    expect(catalog.state.value.total).toBe(1)
    expect(catalog.state.value.totalExact).toBe(false)

    // Reload starts generation 2 while gen 1 count is still pending
    await catalog.reload()
    expect(catalog.state.value.total).toBe(1)
    expect(catalog.state.value.totalExact).toBe(false)

    // Late gen 1 count resolves -> must be ignored
    countGen1.resolve(999)
    await Promise.resolve()
    await Promise.resolve()
    expect(catalog.state.value.total).toBe(1)
    expect(catalog.state.value.totalExact).toBe(false)

    // Locale change starts generation 3 while gen 2 count is still pending
    locale.value = 'ja'
    await vi.waitFor(() => {
      expect(catalog.state.value.items.map((i) => i.id)).toEqual(['ja-1'])
    })

    // Late gen 2 count rejects -> must be ignored with no unhandled rejection
    countGen2.reject(new Error('stale abort error'))
    await Promise.resolve()
    await Promise.resolve()
    expect(catalog.state.value.status).toBe('ready')
    expect(catalog.state.value.total).toBe(1)
    expect(catalog.state.value.totalExact).toBe(false)

    // Current gen 3 count resolves -> updates state
    countGen3.resolve(42)
    await vi.waitFor(() => {
      expect(catalog.state.value.totalExact).toBe(true)
    })
    expect(catalog.state.value.total).toBe(42)
  })

  it('makes total exact when loadAll() reaches the last page and ignores late count()', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const countDef = deferred<number | null>()

    const s1: ScriptSource = {
      id: 'gf',
      name: 'GF',
      homepage: 'https://gf.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async (_d, page) => {
        if (page === 1) {
          return { items: [makeScript('gf', '1'), makeScript('gf', '2')], page: 1, hasMore: true }
        }
        return { items: [makeScript('gf', '3')], page: 2, hasMore: false }
      }),
      count: vi.fn(() => countDef.promise),
      browseUrl: () => 'https://gf.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    await catalog.init()
    expect(catalog.state.value.total).toBe(2)
    expect(catalog.state.value.totalExact).toBe(false)

    await catalog.loadAll()
    expect(catalog.state.value.total).toBe(3)
    expect(catalog.state.value.totalExact).toBe(true)
    expect(catalog.state.value.hasMore).toBe(false)

    // Late count() resolving after loadAll() must not overwrite the loaded exact total
    countDef.resolve(99)
    await Promise.resolve()
    await Promise.resolve()
    expect(catalog.state.value.total).toBe(3)
    expect(catalog.state.value.totalExact).toBe(true)
  })

  it('tracks mixed exactness across two sources until all pending counts settle', async () => {
    const adapter = makeAdapter()
    const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settings.ready

    const s1CountDef = deferred<number | null>()
    const s2CountDef = deferred<number | null>()

    const s1: ScriptSource = {
      id: 's1',
      name: 'S1',
      homepage: 'https://s1.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async () => ({
        items: [makeScript('s1', '1'), makeScript('s1', '2')],
        page: 1,
        hasMore: true,
      })),
      count: vi.fn(() => s1CountDef.promise),
      browseUrl: () => 'https://s1.example',
    }

    const s2: ScriptSource = {
      id: 's2',
      name: 'S2',
      homepage: 'https://s2.example',
      nsfw: false,
      defaultEnabled: true,
      connectHosts: [],
      list: vi.fn(async () => ({
        items: [makeScript('s2', '10')],
        page: 1,
        hasMore: true,
      })),
      count: vi.fn(() => s2CountDef.promise),
      browseUrl: () => 'https://s2.example',
    }

    const catalog = createCatalog({
      domain: 'github.com',
      sources: [s1, s2],
      settings,
      adapter,
      locale: signal<LocaleCode>('en'),
    })

    const initPromise = catalog.init()
    await vi.waitFor(() => {
      expect(s1.count).toHaveBeenCalledTimes(1)
      expect(s2.count).toHaveBeenCalledTimes(1)
    })

    // s1 count resolves fast; s2 count is still pending
    s1CountDef.resolve(50)
    await initPromise

    // s1 exact (50) + s2 estimate (1) = 51, but totalExact is false because s2 is not exact yet
    expect(catalog.state.value.total).toBe(51)
    expect(catalog.state.value.totalExact).toBe(false)

    // s2 count resolves later -> total becomes exact (50 + 25 = 75)
    s2CountDef.resolve(25)
    await vi.waitFor(() => {
      expect(catalog.state.value.totalExact).toBe(true)
    })
    expect(catalog.state.value.total).toBe(75)
  })
})
