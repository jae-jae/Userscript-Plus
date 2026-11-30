import type { HttpClient, HttpRequestInit, KeyValueStore, SourceContext } from '@usp/core'
import { HttpError, SUPPORTED_LOCALES } from '@usp/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { builtinSources, createGreasyforkFamilySource, greasyfork, sleazyfork } from '../src/index'
import bySiteSubset from './fixtures/by-site-subset.json'
import emptyPageFixture from './fixtures/greasyfork-empty-page.json'
import githubPage1Fixture from './fixtures/greasyfork-github-page1.json'
import npmjsPage1Fixture from './fixtures/greasyfork-npmjs-page1.json'

function createMemoryStore(initial: Record<string, unknown> = {}): KeyValueStore {
  const map = new Map<string, unknown>(Object.entries(initial))
  return {
    async get<T>(key: string): Promise<T | undefined> {
      return map.get(key) as T | undefined
    },
    async set<T>(key: string, value: T): Promise<void> {
      map.set(key, value)
    },
    async delete(key: string): Promise<void> {
      map.delete(key)
    },
  }
}

interface RecordedRequest {
  url: string
  init: HttpRequestInit | undefined
}

function createFakeHttp(routes: Record<string, unknown | (() => unknown)>): {
  client: HttpClient
  requests: RecordedRequest[]
} {
  const requests: RecordedRequest[] = []
  const client: HttpClient = {
    async getJson<T = unknown>(url: string, init?: HttpRequestInit): Promise<T> {
      requests.push({ url, init })
      if (!Object.hasOwn(routes, url)) {
        throw new HttpError(`Unexpected URL in test: ${url}`, url, 404)
      }
      const handler = routes[url]
      const result = typeof handler === 'function' ? (handler as () => unknown)() : handler
      return result as T
    },
  }
  return { client, requests }
}

function createContext(
  http: HttpClient,
  cache: KeyValueStore = createMemoryStore(),
  overrides: Partial<SourceContext> = {},
): SourceContext {
  return {
    http,
    cache,
    locale: 'en',
    ...overrides,
  }
}

const isLive =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.USP_LIVE === '1'

describe('builtinSources and built-in configs', () => {
  it('exposes greasyfork and sleazyfork in builtinSources with expected metadata', () => {
    expect(builtinSources).toEqual([greasyfork, sleazyfork])

    expect(greasyfork.id).toBe('greasyfork')
    expect(greasyfork.name).toBe('Greasy Fork')
    expect(greasyfork.homepage).toBe('https://greasyfork.org')
    expect(greasyfork.nsfw).toBe(false)
    expect(greasyfork.defaultEnabled).toBe(true)
    expect(greasyfork.connectHosts).toEqual(['api.greasyfork.org', 'greasyfork.org'])

    expect(sleazyfork.id).toBe('sleazyfork')
    expect(sleazyfork.name).toBe('Sleazy Fork')
    expect(sleazyfork.homepage).toBe('https://sleazyfork.org')
    expect(sleazyfork.nsfw).toBe(true)
    expect(sleazyfork.defaultEnabled).toBe(false)
    expect(sleazyfork.connectHosts).toEqual(['api.sleazyfork.org', 'sleazyfork.org'])
  })

  it('deduplicates connectHosts across apiBase, siteBase, and countUrl', () => {
    const custom = createGreasyforkFamilySource({
      id: 'custom',
      name: 'Custom Fork',
      siteBase: 'https://custom.example',
      apiBase: 'https://api.custom.example',
      countUrl: 'https://cdn.custom.example/by-site.json',
      nsfw: false,
      defaultEnabled: true,
    })
    expect(custom.connectHosts).toEqual(['api.custom.example', 'custom.example', 'cdn.custom.example'])
  })

  it('builds localized browseUrl values', () => {
    expect(greasyfork.browseUrl('github.com', 'en')).toBe(
      'https://greasyfork.org/en/scripts/by-site/github.com',
    )
    expect(greasyfork.browseUrl('github.com', 'zh-CN')).toBe(
      'https://greasyfork.org/zh-CN/scripts/by-site/github.com',
    )
    expect(sleazyfork.browseUrl('a/b', 'ja')).toBe('https://sleazyfork.org/ja/scripts/by-site/a%2Fb')
  })
})

describe('list()', () => {
  it('builds localized, encoded URLs and passes ctx.signal', async () => {
    const controller = new AbortController()
    const url = 'https://api.greasyfork.org/zh-CN/scripts/by-site/foo%2Fbar.json?page=2&filter_locale=0'
    const { client, requests } = createFakeHttp({ [url]: [] })
    const ctx = createContext(client, createMemoryStore(), {
      locale: 'zh-CN',
      signal: controller.signal,
    })

    const page = await greasyfork.list('foo/bar', 2, ctx)
    expect(page).toEqual({ items: [], page: 2, hasMore: false })
    expect(requests).toEqual([{ url, init: { signal: controller.signal } }])
  })

  it('includes filter_locale=0 for every supported locale', async () => {
    const routes = Object.fromEntries(
      SUPPORTED_LOCALES.map((locale) => [
        `https://api.greasyfork.org/${locale}/scripts/by-site/github.com.json?page=1&filter_locale=0`,
        [],
      ]),
    )
    const { client, requests } = createFakeHttp(routes)

    for (const locale of SUPPORTED_LOCALES) {
      await greasyfork.list('github.com', 1, createContext(client, createMemoryStore(), { locale }))
    }

    expect(requests).toHaveLength(SUPPORTED_LOCALES.length)
    for (const [i, locale] of SUPPORTED_LOCALES.entries()) {
      const requestedUrl = new URL(requests[i]?.url ?? '')
      expect(requestedUrl.pathname).toBe(`/${locale}/scripts/by-site/github.com.json`)
      expect(requestedUrl.searchParams.get('page')).toBe('1')
      expect(requestedUrl.searchParams.get('filter_locale')).toBe('0')
    }
  })

  it('validates page is an integer >= 1', async () => {
    const { client, requests } = createFakeHttp({})
    const ctx = createContext(client)

    await expect(greasyfork.list('github.com', 0, ctx)).rejects.toThrow()
    await expect(greasyfork.list('github.com', -2, ctx)).rejects.toThrow()
    await expect(greasyfork.list('github.com', 1.5, ctx)).rejects.toThrow()
    await expect(greasyfork.list('github.com', Number.NaN, ctx)).rejects.toThrow()
    expect(requests).toHaveLength(0)
  })

  it('maps real 100-item fixture and sets hasMore = true', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/github.com.json?page=1&filter_locale=0'
    const { client } = createFakeHttp({ [url]: githubPage1Fixture })

    const page = await greasyfork.list('github.com', 1, createContext(client))
    expect(page.page).toBe(1)
    expect(page.hasMore).toBe(true)
    expect(page.items).toHaveLength(100)

    const first = page.items[0]
    expect(first).toEqual({
      sourceId: 'greasyfork',
      id: '412245',
      name: 'Github Enhancement - High Speed Download',
      description:
        'High-speed download of Git Clone/SSH, Release, Raw, Code(ZIP) and other files (Based on public welfare), project list file quick download (☁)',
      version: '2.6.41',
      authors: [
        {
          name: 'X.I.U',
          url: 'https://greasyfork.org/users/457025-x-i-u',
        },
      ],
      url: 'https://greasyfork.org/scripts/412245-github-enhancement-high-speed-download',
      installUrl:
        'https://update.greasyfork.org/scripts/412245/Github%20%E5%A2%9E%E5%BC%BA%20-%20%E9%AB%98%E9%80%9F%E4%B8%8B%E8%BD%BD.user.js',
      supportUrl: 'https://github.com/XIU2/UserScript',
      locale: 'en',
      license: 'GPL-3.0 License',
      codeSize: 42732,
      totalInstalls: 903482,
      dailyInstalls: 37,
      fanScore: 99,
      ratings: { good: 1457, ok: 9, bad: 3 },
      createdAt: '2020-09-30T06:30:27.000Z',
      updatedAt: '2026-09-05T05:22:15.000Z',
    })

    const withNulls = page.items.find((s) => !('supportUrl' in s) && !('license' in s))
    expect(withNulls).toBeDefined()
    expect(withNulls?.supportUrl).toBeUndefined()
    expect(withNulls?.license).toBeUndefined()
  })

  it('sets hasMore = false when fewer than 100 items or empty page are returned', async () => {
    const smallUrl = 'https://api.greasyfork.org/en/scripts/by-site/npmjs.com.json?page=1&filter_locale=0'
    const emptyUrl = 'https://api.greasyfork.org/en/scripts/by-site/github.com.json?page=999&filter_locale=0'
    const { client } = createFakeHttp({
      [smallUrl]: npmjsPage1Fixture,
      [emptyUrl]: emptyPageFixture,
    })

    const smallPage = await greasyfork.list('npmjs.com', 1, createContext(client))
    expect(smallPage.items).toHaveLength(34)
    expect(smallPage.hasMore).toBe(false)

    const emptyPage = await greasyfork.list('github.com', 999, createContext(client))
    expect(emptyPage.items).toEqual([])
    expect(emptyPage.hasMore).toBe(false)
  })

  it('skips deleted items, invalid entries, and defends against malformed field types', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/test.example.json?page=1&filter_locale=0'
    const payload = [
      null,
      'not-an-object',
      { id: 1, deleted: true, code_url: 'https://update.greasyfork.org/1.user.js' },
      { id: null, code_url: 'https://update.greasyfork.org/2.user.js' },
      { id: 3, code_url: null },
      { id: 4, code_url: '' },
      {
        id: 10,
        name: 123,
        description: null,
        version: null,
        users: ['bad-user', { name: 'Alice', url: 'https://greasyfork.org/users/1' }, { name: 99 }],
        url: null,
        code_url: 'https://update.greasyfork.org/10.user.js',
        support_url: null,
        license: null,
        locale: null,
        code_size: 'not-a-number',
        total_installs: '999',
        daily_installs: null,
        fan_score: 'not-a-score',
        good_ratings: '5',
        ok_ratings: null,
        bad_ratings: undefined,
        created_at: '2026-01-01T00:00:00.000Z',
        code_updated_at: null,
      },
      {
        id: 11,
        code_url: 'https://update.greasyfork.org/11.user.js',
        fan_score: '',
      },
      {
        id: 12,
        code_url: 'https://update.greasyfork.org/12.user.js',
        fan_score: '0.0',
      },
    ]
    const { client } = createFakeHttp({ [url]: payload })

    const page = await greasyfork.list('test.example', 1, createContext(client))
    expect(page.items).toHaveLength(3)
    expect(page.items[0]).toEqual({
      sourceId: 'greasyfork',
      id: '10',
      name: '',
      description: '',
      version: '',
      authors: [
        { name: 'Alice', url: 'https://greasyfork.org/users/1' },
        { name: '', url: '' },
      ],
      url: '',
      installUrl: 'https://update.greasyfork.org/10.user.js',
      codeSize: 0,
      totalInstalls: 0,
      dailyInstalls: 0,
      ratings: { good: 0, ok: 0, bad: 0 },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    expect('fanScore' in (page.items[0] ?? {})).toBe(false)
    expect('fanScore' in (page.items[1] ?? {})).toBe(false)
    expect(page.items[2]?.fanScore).toBe(0)
  })

  it('keeps hasMore = true when raw page has 100 items even if some are deleted', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/big.example.json?page=1&filter_locale=0'
    const payload = Array.from({ length: 100 }, (_, i) => ({
      id: i + 1,
      deleted: i === 0,
      code_url: `https://update.greasyfork.org/${i + 1}.user.js`,
    }))
    const { client } = createFakeHttp({ [url]: payload })

    const page = await greasyfork.list('big.example', 1, createContext(client))
    expect(page.items).toHaveLength(99)
    expect(page.hasMore).toBe(true)
  })

  it('throws HttpError with status 0 when API returns a non-array JSON shape', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/bad.example.json?page=1&filter_locale=0'
    const { client } = createFakeHttp({ [url]: { error: 'unexpected object' } })

    const err = await greasyfork.list('bad.example', 1, createContext(client)).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).url).toBe(url)
    expect((err as HttpError).status).toBe(0)
  })
})

describe('count()', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fetches countUrl on cache miss, stores { at, data }, and handles missing/zero/prototype keys', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'))

    const countUrl = 'https://api.greasyfork.org/scripts/by-site.json'
    const { client, requests } = createFakeHttp({ [countUrl]: bySiteSubset })
    const cache = createMemoryStore()
    const ctx = createContext(client, cache)

    expect(await greasyfork.count?.('github.com', ctx)).toBe(1309)
    expect(requests).toHaveLength(1)

    const stored = await cache.get<{ at: number; data: Record<string, number> }>('by-site')
    expect(stored).toEqual({
      at: Date.now(),
      data: bySiteSubset,
    })

    // Cache hit for subsequent domains
    expect(await greasyfork.count?.('example.com', ctx)).toBe(0)
    expect(await greasyfork.count?.('unknown.example', ctx)).toBeNull()
    expect(await greasyfork.count?.('toString', ctx)).toBeNull()
    expect(requests).toHaveLength(1)
  })

  it('refetches after 24 hours have elapsed', async () => {
    vi.useFakeTimers()
    const start = new Date('2026-11-29T00:00:00.000Z').getTime()
    vi.setSystemTime(start)

    let version = 1
    const countUrl = 'https://api.greasyfork.org/scripts/by-site.json'
    const { client, requests } = createFakeHttp({
      [countUrl]: () => ({ 'github.com': version === 1 ? 100 : 200 }),
    })
    const cache = createMemoryStore()
    const ctx = createContext(client, cache)

    expect(await greasyfork.count?.('github.com', ctx)).toBe(100)
    expect(requests).toHaveLength(1)

    // 23h 59m later -> still fresh
    vi.setSystemTime(start + 24 * 60 * 60 * 1000 - 1)
    expect(await greasyfork.count?.('github.com', ctx)).toBe(100)
    expect(requests).toHaveLength(1)

    // Exactly 24h later -> expired, refetches
    version = 2
    vi.setSystemTime(start + 24 * 60 * 60 * 1000)
    expect(await greasyfork.count?.('github.com', ctx)).toBe(200)
    expect(requests).toHaveLength(2)
  })

  it('returns stale cached data on network error and rethrows when no cache exists', async () => {
    vi.useFakeTimers()
    const now = new Date('2026-11-29T12:00:00.000Z').getTime()
    vi.setSystemTime(now)

    const countUrl = 'https://api.greasyfork.org/scripts/by-site.json'
    const { client } = createFakeHttp({
      [countUrl]: () => {
        throw new HttpError('Network down', countUrl, 0)
      },
    })

    // Without cache -> rethrows
    await expect(
      greasyfork.count?.('github.com', createContext(client, createMemoryStore())),
    ).rejects.toThrow(HttpError)

    // With stale cache (>24h old) -> returns stale value
    const staleCache = createMemoryStore({
      'by-site': {
        at: now - 25 * 60 * 60 * 1000,
        data: { 'github.com': 1309 },
      },
    })
    expect(await greasyfork.count?.('github.com', createContext(client, staleCache))).toBe(1309)
  })

  it('throws HttpError if countUrl returns non-object JSON without cache', async () => {
    const countUrl = 'https://api.greasyfork.org/scripts/by-site.json'
    const { client } = createFakeHttp({ [countUrl]: ['not', 'an', 'object'] })

    const err = await greasyfork
      .count?.('github.com', createContext(client, createMemoryStore()))
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect((err as HttpError).status).toBe(0)
  })

  it('returns null for sleazyfork.count without making network requests', async () => {
    const { client, requests } = createFakeHttp({})
    const count = await sleazyfork.count?.('github.com', createContext(client))
    expect(count).toBeNull()
    expect(requests).toHaveLength(0)
  })
})

describe.skipIf(!isLive)('live API smoke test (USP_LIVE=1)', () => {
  it('fetches page 1 and count from Greasy Fork', async () => {
    const liveHttp: HttpClient = {
      async getJson<T = unknown>(url: string, init?: HttpRequestInit): Promise<T> {
        const res = await fetch(url, {
          signal: init?.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            ...init?.headers,
          },
        })
        if (!res.ok) throw new HttpError(`HTTP ${res.status}`, url, res.status)
        return (await res.json()) as T
      },
    }
    const ctx = createContext(liveHttp)
    const page = await greasyfork.list('github.com', 1, ctx)
    expect(page.items.length).toBeGreaterThan(0)
    expect(page.hasMore).toBe(true)

    const count = await greasyfork.count?.('github.com', ctx)
    expect(typeof count).toBe('number')
    expect(count).toBeGreaterThan(0)
  })
})
