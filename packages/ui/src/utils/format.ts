import type { BadgeCorner, LocaleCode, ScriptSource, Settings, Translator } from '@usp/core'

export function isSafeHttpUrl(url: string | undefined): url is string {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function isSourceEnabled(settings: Settings, source: ScriptSource): boolean {
  return settings.enabledSources[source.id] ?? source.defaultEnabled
}

export function getPrimarySubtag(locale: string): string {
  const [primary = ''] = locale.trim().toLowerCase().split(/[-_]/)
  return primary
}

export function getLanguageLabel(code: string, uiLocale: LocaleCode): string {
  const normalized = getPrimarySubtag(code)
  if (!normalized) return code
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames([uiLocale], { type: 'language' })
      const name = display.of(normalized)
      if (name && name.toLowerCase() !== normalized) {
        return `${name} (${normalized})`
      }
    }
  } catch {
    // Fallback to raw code when Intl.DisplayNames rejects a subtag
  }
  return normalized
}

export function formatBytes(bytes: number, i18n: Translator): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${i18n.formatNumber(Math.round(bytes))} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(2)} MB`
}

export function clampBadgeOffsetY(offsetY: number): number {
  const max = typeof window !== 'undefined' && window.innerHeight > 80 ? window.innerHeight - 56 : 800
  return Math.max(8, Math.min(Math.round(offsetY), max))
}

export function getCornerPositionStyle(corner: BadgeCorner, offsetY: number): Record<string, string> {
  const y = `${clampBadgeOffsetY(offsetY)}px`
  const x = '16px'
  switch (corner) {
    case 'tl':
      return { top: y, left: x }
    case 'tr':
      return { top: y, right: x }
    case 'bl':
      return { bottom: y, left: x }
    case 'br':
      return { bottom: y, right: x }
  }
}

/**
 * Install counts in one consistent style. CJK locales group by 万 (10,000), so smaller numbers keep
 * thousands separators ("3,088") instead of Intl's ungrouped compact output ("3088"); other locales
 * use compact notation ("3.1K").
 */
export function formatInstalls(n: number, i18n: Translator): string {
  const lang = getPrimarySubtag(i18n.locale.value)
  if (n < 1000 || ((lang === 'zh' || lang === 'ja') && n < 10_000)) return i18n.formatNumber(n)
  return i18n.formatNumber(n, { compact: true })
}

/** Format a catalog total, appending the locale's "+" indicator when it is still a lower bound. */
export function formatCatalogTotal(
  count: number,
  totalExact: boolean | undefined,
  i18n: Translator,
  opts?: { compact?: boolean },
): string {
  const formatted = opts?.compact ? formatInstalls(count, i18n) : i18n.formatNumber(count)
  return totalExact === false ? i18n.t('count.atLeast', { count: formatted }) : formatted
}

/** Scripts whose last code update is older than a year are shown as stale. */
export function isStale(iso: string): boolean {
  const ms = Date.parse(iso)
  return !Number.isFinite(ms) || Date.now() - ms > 365 * 86_400_000
}

/** Ratings worth flagging: enough votes and mostly negative or mixed. */
export const LOW_RATING_PCT = 80

export type Freshness = 'new' | 'mid' | 'old'

export function getFreshness(iso: string): Freshness {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return 'old'
  const days = (Date.now() - ms) / 86_400_000
  if (days <= 30) return 'new'
  if (days <= 180) return 'mid'
  return 'old'
}

export function getRatingPercent(ratings: { good: number; ok: number; bad: number }): number | null {
  const total = ratings.good + ratings.ok + ratings.bad
  if (total <= 0) return null
  return Math.round(((ratings.good + 0.5 * ratings.ok) / total) * 100)
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function canAnimateElement(el: Element | null | undefined): el is HTMLElement | SVGElement {
  return Boolean(el && typeof (el as Element).animate === 'function' && !prefersReducedMotion())
}
