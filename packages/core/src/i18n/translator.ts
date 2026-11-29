import { computed, type ReadonlySignal } from '@preact/signals-core'
import { resolveLocale } from '../locale'
import type { LocaleCode, MessageParams, Translator } from '../types'
import { catalogs, en } from './locales'

const RELATIVE_UNITS: ReadonlyArray<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: 'year', seconds: 365 * 86_400 },
  { unit: 'month', seconds: 30 * 86_400 },
  { unit: 'week', seconds: 7 * 86_400 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
  { unit: 'second', seconds: 1 },
]

function getOrCreate<K, V>(cache: Map<K, V>, key: K, create: () => V): V {
  let cached = cache.get(key)
  if (!cached) {
    cached = create()
    cache.set(key, cached)
  }
  return cached
}

function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template
  return template.replace(/\{([^{}]+)\}/g, (match, name: string) => {
    if (Object.hasOwn(params, name) && params[name] !== undefined) {
      return String(params[name])
    }
    return match
  })
}

export function createTranslator(
  language: ReadonlySignal<'auto' | LocaleCode>,
  uiLanguage: string,
): Translator {
  const locale = computed<LocaleCode>(() => resolveLocale(language.value, uiLanguage))

  const pluralRulesCache = new Map<LocaleCode, Intl.PluralRules>()
  const numberFormatCache = new Map<string, Intl.NumberFormat>()
  const relativeFormatCache = new Map<LocaleCode, Intl.RelativeTimeFormat>()
  const dateFormatCache = new Map<LocaleCode, Intl.DateTimeFormat>()

  const getPluralRules = (loc: LocaleCode): Intl.PluralRules =>
    getOrCreate(pluralRulesCache, loc, () => new Intl.PluralRules(loc))

  const getNumberFormat = (loc: LocaleCode, compact: boolean): Intl.NumberFormat =>
    getOrCreate(
      numberFormatCache,
      `${loc}:${compact ? 'compact' : 'standard'}`,
      () => new Intl.NumberFormat(loc, compact ? { notation: 'compact' } : {}),
    )

  const getRelativeFormat = (loc: LocaleCode): Intl.RelativeTimeFormat =>
    getOrCreate(relativeFormatCache, loc, () => new Intl.RelativeTimeFormat(loc, { numeric: 'auto' }))

  const getDateFormat = (loc: LocaleCode): Intl.DateTimeFormat =>
    getOrCreate(dateFormatCache, loc, () => new Intl.DateTimeFormat(loc, { dateStyle: 'medium' }))

  const enCatalog = en as Record<string, string | undefined>

  return {
    locale,
    t(key: string, params?: MessageParams): string {
      const loc = locale.value
      const locCatalog = catalogs[loc] as Record<string, string | undefined>

      const candidates: string[] =
        params && typeof params.count === 'number'
          ? [`${key}_${getPluralRules(loc).select(params.count)}`, `${key}_other`, key]
          : [key]

      for (const candidate of candidates) {
        const msg = locCatalog[candidate] ?? enCatalog[candidate]
        if (msg !== undefined) {
          return interpolate(msg, params)
        }
      }

      return interpolate(key, params)
    },
    formatNumber(n: number, opts?: { compact?: boolean }): string {
      const loc = locale.value
      return getNumberFormat(loc, opts?.compact === true).format(n)
    },
    formatRelative(iso: string): string {
      const loc = locale.value
      const ms = Date.parse(iso)
      if (!Number.isFinite(ms)) return iso

      const diffSeconds = (ms - Date.now()) / 1000
      const absSeconds = Math.abs(diffSeconds)
      const formatter = getRelativeFormat(loc)

      for (const { unit, seconds } of RELATIVE_UNITS) {
        if (absSeconds >= seconds || unit === 'second') {
          const rounded = Math.round(diffSeconds / seconds) || 0
          return formatter.format(rounded, unit)
        }
      }

      return formatter.format(0, 'second')
    },
    formatDate(iso: string): string {
      const loc = locale.value
      const ms = Date.parse(iso)
      if (!Number.isFinite(ms)) return iso
      return getDateFormat(loc).format(ms)
    },
  }
}
