import type { QueryInput, SortKey, UserScript } from './types'

const MS_PER_DAY = 86_400_000
const WORD_CHAR_RE = /[\p{L}\p{N}]/u

function normalizeText(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

function primaryLocaleSubtag(locale: string): string {
  return locale.trim().toLowerCase().split(/[-_]/)[0] ?? ''
}

function prevCharIsWord(text: string, idx: number): boolean {
  if (idx === 0) return false
  const code = text.charCodeAt(idx - 1)
  const ch =
    code >= 0xdc00 && code <= 0xdfff && idx >= 2 ? text.slice(idx - 2, idx) : text.slice(idx - 1, idx)
  return WORD_CHAR_RE.test(ch)
}

function hasWordStartMatch(text: string, token: string): boolean {
  let from = 0
  while (from <= text.length - token.length) {
    const idx = text.indexOf(token, from)
    if (idx === -1) return false
    if (!prevCharIsWord(text, idx)) return true
    from = idx + 1
  }
  return false
}

function isSubsequence(needle: string, haystack: string): boolean {
  let pos = 0
  for (const ch of needle) {
    const idx = haystack.indexOf(ch, pos)
    if (idx === -1) return false
    pos = idx + ch.length
  }
  return true
}

function scoreScript(script: UserScript, tokens: readonly string[]): number {
  const normName = normalizeText(script.name)
  const normAuthors = script.authors.map((a) => normalizeText(a.name))
  const normDescription = normalizeText(script.description)

  let totalScore = 0
  for (const token of tokens) {
    if (hasWordStartMatch(normName, token)) {
      totalScore += 100
    } else if (normName.includes(token)) {
      totalScore += 60
    } else if (normAuthors.some((author) => author.includes(token))) {
      totalScore += 40
    } else if (normDescription.includes(token)) {
      totalScore += 20
    } else if (isSubsequence(token, normName)) {
      totalScore += 10
    } else {
      return 0
    }
  }
  return totalScore
}

function ratingScore(script: UserScript): number {
  const { good, ok, bad } = script.ratings
  return (good + 0.5 * ok + 1) / (good + ok + bad + 2)
}

function parseTimestamp(iso: string): number {
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : 0
}

function compareByKey(a: UserScript, b: UserScript, key: Exclude<SortKey, 'relevance'>): number {
  switch (key) {
    case 'daily':
      return a.dailyInstalls - b.dailyInstalls
    case 'total':
      return a.totalInstalls - b.totalInstalls
    case 'updated':
      return parseTimestamp(a.updatedAt) - parseTimestamp(b.updatedAt)
    case 'created':
      return parseTimestamp(a.createdAt) - parseTimestamp(b.createdAt)
    case 'name':
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
    case 'rating':
      return ratingScore(a) - ratingScore(b)
  }
}

interface RankedItem {
  script: UserScript
  score: number
  index: number
}

/** Pure search + filter + sort. "relevance" keeps source order unless a search is active. */
export function queryScripts(items: readonly UserScript[], input: QueryInput): UserScript[] {
  const { filters, sort } = input
  const wantedLocales =
    filters.locales.length > 0 ? new Set(filters.locales.map(primaryLocaleSubtag).filter(Boolean)) : null
  const now = filters.updatedWithinDays !== null ? Date.now() : 0
  const maxAgeMs = filters.updatedWithinDays !== null ? filters.updatedWithinDays * MS_PER_DAY : 0

  const trimmedSearch = input.search.trim()
  const tokens = trimmedSearch.length > 0 ? normalizeText(trimmedSearch).split(/\s+/).filter(Boolean) : []
  const hasSearch = tokens.length > 0

  const ranked: RankedItem[] = []

  for (const [i, script] of items.entries()) {
    if (wantedLocales !== null) {
      if (!script.locale) continue
      if (!wantedLocales.has(primaryLocaleSubtag(script.locale))) continue
    }

    if (script.totalInstalls < filters.minTotalInstalls) continue

    if (filters.updatedWithinDays !== null) {
      const updatedMs = Date.parse(script.updatedAt)
      if (!Number.isFinite(updatedMs) || now - updatedMs > maxAgeMs) continue
    }

    if (hasSearch) {
      const score = scoreScript(script, tokens)
      if (score === 0) continue
      ranked.push({ script, score, index: i })
    } else {
      ranked.push({ script, score: 0, index: i })
    }
  }

  if (sort.key === 'relevance') {
    if (!hasSearch) {
      return ranked.map((entry) => entry.script)
    }
    ranked.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      if (b.script.dailyInstalls !== a.script.dailyInstalls) {
        return b.script.dailyInstalls - a.script.dailyInstalls
      }
      return a.index - b.index
    })
    return ranked.map((entry) => entry.script)
  }

  const dirFactor = sort.dir === 'desc' ? -1 : 1
  const sortKey = sort.key
  ranked.sort((a, b) => {
    const primary = compareByKey(a.script, b.script, sortKey) * dirFactor
    if (primary !== 0) return primary
    if (b.script.dailyInstalls !== a.script.dailyInstalls) {
      return b.script.dailyInstalls - a.script.dailyInstalls
    }
    return a.index - b.index
  })

  return ranked.map((entry) => entry.script)
}
