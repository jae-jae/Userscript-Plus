import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type QueryInput, queryScripts, type UserScript } from '../src/index'

function makeScript(overrides: Partial<UserScript> & { id: string }): UserScript {
  return {
    sourceId: 'gf',
    name: `Script ${overrides.id}`,
    description: 'Some description',
    version: '1.0.0',
    authors: [{ name: 'Alice', url: 'https://example.com/alice' }],
    url: `https://example.com/${overrides.id}`,
    installUrl: `https://example.com/${overrides.id}.user.js`,
    totalInstalls: 100,
    dailyInstalls: 10,
    ratings: { good: 5, ok: 0, bad: 0 },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-09-25T00:00:00.000Z',
    ...overrides,
  }
}

const baseInput = (overrides: Partial<QueryInput> = {}): QueryInput => ({
  search: '',
  sort: { ...DEFAULT_SETTINGS.sort },
  filters: { ...DEFAULT_SETTINGS.filters },
  ...overrides,
})

describe('queryScripts', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-01T00:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('never mutates the input array', () => {
    const items = [makeScript({ id: '1', dailyInstalls: 5 }), makeScript({ id: '2', dailyInstalls: 50 })]
    const frozen = Object.freeze([...items])
    const result = queryScripts(frozen, baseInput({ sort: { key: 'daily', dir: 'desc' } }))
    expect(result.map((s) => s.id)).toEqual(['2', '1'])
    expect(items.map((s) => s.id)).toEqual(['1', '2'])
  })

  it('filters by locales (primary subtag), minTotalInstalls, and updatedWithinDays', () => {
    const items = [
      makeScript({ id: 'zh-cn', locale: 'zh-CN', totalInstalls: 500, updatedAt: '2026-09-28T00:00:00.000Z' }),
      makeScript({ id: 'zh-tw', locale: 'zh-TW', totalInstalls: 500, updatedAt: '2026-09-20T00:00:00.000Z' }),
      makeScript({ id: 'en-low', locale: 'en-US', totalInstalls: 50, updatedAt: '2026-09-29T00:00:00.000Z' }),
      makeScript({ id: 'no-loc', totalInstalls: 1000, updatedAt: '2026-09-30T00:00:00.000Z' }),
    ]

    const res = queryScripts(
      items,
      baseInput({
        filters: { locales: ['ZH'], minTotalInstalls: 100, updatedWithinDays: 7 },
        sort: { key: 'relevance', dir: 'desc' },
      }),
    )
    expect(res.map((s) => s.id)).toEqual(['zh-cn'])

    // Empty locales allows scripts without locale
    const allLocales = queryScripts(
      items,
      baseInput({
        filters: { locales: [], minTotalInstalls: 100, updatedWithinDays: null },
        sort: { key: 'relevance', dir: 'desc' },
      }),
    )
    expect(allLocales.map((s) => s.id)).toEqual(['zh-cn', 'zh-tw', 'no-loc'])
  })

  it('performs multi-token normalized search with scoring tiers and CJK support', () => {
    const items = [
      makeScript({
        id: 'desc',
        name: 'Other Tool',
        description: 'Enhances Café GitHub view',
        dailyInstalls: 500,
      }),
      makeScript({
        id: 'author',
        name: 'Helper',
        authors: [{ name: 'GithubBot', url: '' }],
        dailyInstalls: 500,
      }),
      makeScript({ id: 'substr', name: 'MyGithubHelper', dailyInstalls: 10 }),
      makeScript({ id: 'word', name: 'Awesome GitHub Tweaks', dailyInstalls: 5 }),
      makeScript({ id: 'cjk', name: '百度网盘直接下载助手', description: '高速下载', dailyInstalls: 200 }),
    ]

    // Single token scoring order: word-start (100) > substring (60) > author (40) > description (20)
    const ranked = queryScripts(
      items,
      baseInput({ search: 'github', sort: { key: 'relevance', dir: 'asc' } }),
    )
    expect(ranked.map((s) => s.id)).toEqual(['word', 'substr', 'author', 'desc'])

    // Diacritic-insensitive + multi-token AND search
    const multi = queryScripts(
      items,
      baseInput({ search: 'cafe github', sort: { key: 'relevance', dir: 'desc' } }),
    )
    expect(multi.map((s) => s.id)).toEqual(['desc'])

    // Fuzzy subsequence match on name (score 10 < description 20)
    const fuzzyOnly = queryScripts(
      [
        makeScript({ id: 'f', name: 'GitHub Dark', dailyInstalls: 1000 }),
        makeScript({ id: 'd', name: 'Other', description: 'Supports ghd mode', dailyInstalls: 1 }),
        makeScript({ id: 'no', name: 'Dark' }),
      ],
      baseInput({ search: 'ghd', sort: { key: 'relevance', dir: 'desc' } }),
    )
    expect(fuzzyOnly.map((s) => s.id)).toEqual(['d', 'f'])

    // CJK multi-token
    const cjk = queryScripts(
      items,
      baseInput({ search: '网盘 高速', sort: { key: 'relevance', dir: 'desc' } }),
    )
    expect(cjk.map((s) => s.id)).toEqual(['cjk'])
  })

  it('supports every sort key, asc/desc, dailyInstalls tie-breaker, and stable input order', () => {
    const items = [
      makeScript({
        id: 'a',
        name: 'Script 10',
        dailyInstalls: 20,
        totalInstalls: 200,
        createdAt: '2026-01-03T00:00:00.000Z',
        updatedAt: '2026-09-03T00:00:00.000Z',
        ratings: { good: 1, ok: 0, bad: 1 }, // (1+1)/4 = 0.5
      }),
      makeScript({
        id: 'b',
        name: 'script 2',
        dailyInstalls: 50,
        totalInstalls: 100,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-09-01T00:00:00.000Z',
        ratings: { good: 10, ok: 0, bad: 0 }, // 11/12
      }),
      makeScript({
        id: 'c',
        name: 'Script 2',
        dailyInstalls: 50,
        totalInstalls: 300,
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-09-02T00:00:00.000Z',
        ratings: { good: 0, ok: 2, bad: 0 }, // (1+1)/4 = 0.5
      }),
    ]

    // Relevance without search preserves input order regardless of dir
    expect(
      queryScripts(items, baseInput({ sort: { key: 'relevance', dir: 'asc' } })).map((s) => s.id),
    ).toEqual(['a', 'b', 'c'])

    // daily desc (b and c tie on 50 -> stable order b then c)
    expect(queryScripts(items, baseInput({ sort: { key: 'daily', dir: 'desc' } })).map((s) => s.id)).toEqual([
      'b',
      'c',
      'a',
    ])
    expect(queryScripts(items, baseInput({ sort: { key: 'daily', dir: 'asc' } })).map((s) => s.id)).toEqual([
      'a',
      'b',
      'c',
    ])

    // total
    expect(queryScripts(items, baseInput({ sort: { key: 'total', dir: 'desc' } })).map((s) => s.id)).toEqual([
      'c',
      'a',
      'b',
    ])
    expect(queryScripts(items, baseInput({ sort: { key: 'total', dir: 'asc' } })).map((s) => s.id)).toEqual([
      'b',
      'a',
      'c',
    ])

    // updated & created
    expect(
      queryScripts(items, baseInput({ sort: { key: 'updated', dir: 'desc' } })).map((s) => s.id),
    ).toEqual(['a', 'c', 'b'])
    expect(queryScripts(items, baseInput({ sort: { key: 'created', dir: 'asc' } })).map((s) => s.id)).toEqual(
      ['b', 'c', 'a'],
    )

    // name (numeric: 2 before 10, case-insensitive; b and c tie on name & dailyInstalls -> stable b then c)
    expect(queryScripts(items, baseInput({ sort: { key: 'name', dir: 'asc' } })).map((s) => s.id)).toEqual([
      'b',
      'c',
      'a',
    ])
    expect(queryScripts(items, baseInput({ sort: { key: 'name', dir: 'desc' } })).map((s) => s.id)).toEqual([
      'a',
      'b',
      'c',
    ])

    // rating: b (11/12) > c & a (0.5), tie between c and a breaks by dailyInstalls desc (c=50 > a=20)
    expect(queryScripts(items, baseInput({ sort: { key: 'rating', dir: 'desc' } })).map((s) => s.id)).toEqual(
      ['b', 'c', 'a'],
    )
    expect(queryScripts(items, baseInput({ sort: { key: 'rating', dir: 'asc' } })).map((s) => s.id)).toEqual([
      'c',
      'a',
      'b',
    ])
  })
})
